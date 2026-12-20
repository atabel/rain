#!/usr/bin/env node
// Sincroniza nuevas issues de Sentry con issues de GitHub (idempotente por marcador).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = process.env.RAIN_REPO || 'atabel/rain';
const SENTRY_BASE = process.env.SENTRY_BASE_URL || 'https://sentry.io';
const CONFIG_FILE = path.join(os.homedir(), '.config/rain/sentry.env');
const STATE_DIR = path.join(os.homedir(), '.local/state/rain');
const STATE_FILE = path.join(STATE_DIR, 'sentry-sync.json');

const LABELS = [
    { name: 'source:sentry', color: 'f97316', description: 'Issue creada desde Sentry' },
    { name: 'triage:new', color: 'fbca04', description: 'Pendiente de clasificar por el agente' },
];

function loadEnvFile(file) {
    if (!fs.existsSync(file)) return;
    for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq === -1) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        if (!(key in process.env)) process.env[key] = value;
    }
}

function argValue(name) {
    const prefix = `${name}=`;
    const arg = process.argv.slice(2).find((a) => a.startsWith(prefix));
    return arg ? arg.slice(prefix.length) : undefined;
}

function gh(args) {
    return execFileSync('gh', args, { encoding: 'utf8', env: process.env });
}

function truncate(text, max) {
    const clean = String(text ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function releaseOf(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return value.version || value.name || '';
}

async function sentryGet(pathname, token) {
    const res = await fetch(`${SENTRY_BASE}${pathname}`, {
        headers: {
            Authorization: `Bearer ${token}`,
            'User-Agent': 'rain-sentry-sync',
        },
    });
    if (!res.ok) {
        throw new Error(`Sentry ${res.status} ${res.statusText} en ${pathname}: ${await res.text()}`);
    }
    return res.json();
}

function ensureLabels() {
    const existing = new Set(
        JSON.parse(gh(['label', 'list', '--repo', REPO, '--limit', '200', '--json', 'name'])).map(
            (l) => l.name,
        ),
    );
    for (const label of LABELS) {
        if (existing.has(label.name)) continue;
        gh([
            'label',
            'create',
            label.name,
            '--repo',
            REPO,
            '--color',
            label.color,
            '--description',
            label.description,
        ]);
    }
}

function existingSentryIssues() {
    const issues = JSON.parse(
        gh(['issue', 'list', '--repo', REPO, '--state', 'all', '--limit', '1000', '--json', 'number,body']),
    );
    const map = new Map();
    for (const issue of issues) {
        const match = /<!--\s*sentry:(\d+)\s*-->/.exec(issue.body || '');
        if (match) map.set(match[1], issue.number);
    }
    return map;
}

function formatStack(event) {
    const entry = event?.entries?.find((e) => e.type === 'exception');
    const values = entry?.data?.values ?? [];
    const exc = values[values.length - 1] ?? values[0];
    const frames = exc?.stacktrace?.frames ?? [];
    if (!frames.length) return '';
    const lines = frames
        .slice(-15)
        .reverse()
        .map(
            (f) =>
                `    at ${f.function || '<anonymous>'} (${f.filename || f.absPath || '?'}:${f.lineno ?? '?'}${f.colno != null ? `:${f.colno}` : ''})`,
        );
    const header = exc?.type ? `${exc.type}: ${exc.value ?? ''}` : '';
    return [header, ...lines].filter(Boolean).join('\n');
}

function buildBody(issue, event) {
    const project = issue.project?.slug || issue.project?.name || process.env.SENTRY_PROJECT || '';
    const firstSeen = issue.firstSeen ? new Date(issue.firstSeen).toISOString() : 'desconocido';
    const lastSeen = issue.lastSeen ? new Date(issue.lastSeen).toISOString() : 'desconocido';
    const tags = event?.tags ?? [];
    const envTag = tags.find((t) => t.key === 'environment')?.value;
    const release =
        releaseOf(event?.release) || releaseOf(issue.lastRelease) || releaseOf(issue.firstRelease);
    const stack = formatStack(event);

    const lines = [
        `<!-- sentry:${issue.id} -->`,
        `## ${issue.title || issue.shortId}`,
        '',
        `- **Sentry:** [${issue.shortId}](${issue.permalink})`,
        `- **Proyecto:** ${project}`,
        `- **Nivel:** ${issue.level || 'error'}`,
        `- **Eventos:** ${Number(issue.count ?? 0)} · **Usuarios:** ${Number(issue.userCount ?? 0)}`,
        `- **Primera vez:** ${firstSeen}`,
        `- **Última vez:** ${lastSeen}`,
    ];
    if (release) lines.push(`- **Release:** ${release}`);
    if (envTag) lines.push(`- **Entorno:** ${envTag}`);
    if (issue.culprit) lines.push(`- **Culprit:** ${issue.culprit}`);
    lines.push('', '_Issue generada automáticamente desde Sentry._');
    if (stack) {
        lines.push('', '### Stacktrace (evento más reciente)', '', '```', stack.replace(/```/g, '` ` `'), '```');
    }
    return lines.join('\n');
}

async function main() {
    loadEnvFile(CONFIG_FILE);
    const token = process.env.SENTRY_AUTH_TOKEN;
    const org = process.env.SENTRY_ORG;
    const project = process.env.SENTRY_PROJECT;
    if (!token || !org || !project) {
        throw new Error(`Faltan SENTRY_AUTH_TOKEN/SENTRY_ORG/SENTRY_PROJECT (${CONFIG_FILE})`);
    }

    const dryRun = process.argv.includes('--dry-run');
    const maxPerRun = Number(argValue('--max') ?? process.env.SENTRY_MAX_PER_RUN ?? 5);
    const lookbackHours = Number(
        argValue('--lookback-hours') ?? process.env.SENTRY_LOOKBACK_HOURS ?? 24,
    );
    const minEvents = Number(process.env.SENTRY_MIN_EVENTS ?? 1);
    const sinceHours = argValue('--since-hours');

    let state = {};
    if (fs.existsSync(STATE_FILE)) {
        try {
            state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        } catch {
            state = {};
        }
    }

    const startedAt = new Date();
    let cutoff;
    if (sinceHours !== undefined) {
        cutoff = new Date(startedAt.getTime() - Number(sinceHours) * 3600_000);
    } else if (state.lastRun) {
        cutoff = new Date(new Date(state.lastRun).getTime() - 60_000);
    } else {
        cutoff = new Date(startedAt.getTime() - lookbackHours * 3600_000);
    }

    const query = encodeURIComponent('is:unresolved');
    const issues = await sentryGet(
        `/api/0/projects/${org}/${project}/issues/?query=${query}&limit=100&sort=date`,
        token,
    );

    const candidates = issues
        .filter((issue) => {
            if (issue.status !== 'unresolved') return false;
            if (issue.substatus === 'ignored') return false;
            const firstSeen = new Date(issue.firstSeen).getTime();
            if (!(firstSeen >= cutoff.getTime())) return false;
            const count = Number(issue.count ?? issue.numEvents ?? 0);
            return count >= minEvents;
        })
        .sort((a, b) => new Date(a.firstSeen) - new Date(b.firstSeen));

    if (!dryRun) ensureLabels();
    const existing = existingSentryIssues();

    const created = [];
    for (const issue of candidates) {
        if (existing.has(String(issue.id))) {
            if (dryRun) console.log(`[skip] ya existe issue para ${issue.shortId} (#${existing.get(String(issue.id))})`);
            continue;
        }
        if (created.length >= maxPerRun) break;

        const title = `[Sentry] ${truncate(issue.title || issue.metadata?.value || issue.shortId, 180)}`;
        if (dryRun) {
            console.log(
                `[dry-run] Crearía: ${title} (${issue.shortId}, id ${issue.id}, firstSeen ${issue.firstSeen}, count ${issue.count})`,
            );
            created.push(issue);
            continue;
        }

        let event = null;
        try {
            event = await sentryGet(`/api/0/issues/${issue.id}/events/latest/`, token);
        } catch (err) {
            console.error(`Aviso: no se pudo obtener el último evento de ${issue.shortId}: ${err.message}`);
        }
        const body = buildBody(issue, event);
        const url = gh([
            'issue',
            'create',
            '--repo',
            REPO,
            '--title',
            title,
            '--body',
            body,
            '--label',
            'source:sentry',
            '--label',
            'triage:new',
        ]).trim();
        console.log(`CREATED ${url} — ${title} (${issue.shortId})`);
        created.push(issue);
    }

    if (dryRun) {
        console.log(`[dry-run] Candidatas: ${created.length}`);
        return;
    }

    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(
        STATE_FILE,
        JSON.stringify({ lastRun: startedAt.toISOString(), lastResult: { created: created.length } }, null, 2),
    );
    console.log(`Creadas: ${created.length}`);
}

main().catch((err) => {
    console.error(err.stack || err.message || err);
    process.exitCode = 1;
});
