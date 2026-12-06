// monitor.js  (put it in src/routes/monitor.js or wherever you like)
const express = require('express');
const os = require('os');
const fs = require('fs');
const { monitorEventLoopDelay } = require('perf_hooks');

const router = express.Router();

// ---------- Auth (server stats sensitive hote hain) ----------
// .env me MONITOR_KEY=koi_secret_key set karo, phir:
// http://IP:PORT/monitor?key=koi_secret_key
function auth(req, res, next) {
    const key = process.env.MONITOR_KEY;
    if (!key) {
        if (process.env.NODE_ENV === 'production') {
            return res.status(403).json({ success: false, message: 'MONITOR_KEY not configured' });
        }
        return next(); // dev me open
    }
    const provided = req.query.key || req.headers['x-monitor-key'];
    if (provided !== key) return res.status(401).json({ success: false, message: 'Unauthorized' });
    next();
}

// ---------- CPU sampling (har 1 sec me cache) ----------
const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();

function cpuTimes() {
    let idle = 0, total = 0;
    for (const c of os.cpus()) {
        for (const t in c.times) total += c.times[t];
        idle += c.times.idle;
    }
    return { idle, total };
}

let prevSys = cpuTimes();
let prevProc = { usage: process.cpuUsage(), time: process.hrtime.bigint() };
let cpu = { system: 0, process: 0 };

setInterval(() => {
    // system-wide CPU %
    const now = cpuTimes();
    const idleDiff = now.idle - prevSys.idle;
    const totalDiff = now.total - prevSys.total;
    cpu.system = totalDiff > 0 ? +((1 - idleDiff / totalDiff) * 100).toFixed(1) : 0;
    prevSys = now;

    // sirf is Node process ka CPU %
    const usage = process.cpuUsage();
    const time = process.hrtime.bigint();
    const usedMicros = usage.user - prevProc.usage.user + (usage.system - prevProc.usage.system);
    const elapsedMicros = Number(time - prevProc.time) / 1000;
    cpu.process = elapsedMicros > 0 ? +((usedMicros / elapsedMicros) * 100).toFixed(1) : 0;
    prevProc = { usage, time };
}, 1000).unref();

const mb = (b) => +(b / 1024 / 1024).toFixed(1);
const gb = (b) => +(b / 1024 / 1024 / 1024).toFixed(2);

async function getDisk() {
    try {
        const s = await fs.promises.statfs(process.cwd()); // Node >= 18.15
        const total = s.blocks * s.bsize;
        const free = s.bavail * s.bsize;
        return { totalGB: gb(total), usedGB: gb(total - free), freeGB: gb(free), usedPercent: +(((total - free) / total) * 100).toFixed(1) };
    } catch {
        return null;
    }
}

async function collect() {
    const mem = process.memoryUsage();
    const total = os.totalmem();
    const free = os.freemem();

    return {
        timestamp: new Date().toISOString(),
        server: {
            hostname: os.hostname(),
            platform: `${os.platform()} ${os.release()}`,
            nodeVersion: process.version,
            pid: process.pid,
            uptimeProcessSec: Math.floor(process.uptime()),
            uptimeSystemSec: Math.floor(os.uptime()),
        },
        cpu: {
            cores: os.cpus().length,
            model: os.cpus()[0]?.model,
            systemUsagePercent: cpu.system,
            processUsagePercent: cpu.process,
            loadAvg: os.loadavg().map((n) => +n.toFixed(2)), // 1, 5, 15 min (Windows pe 0)
        },
        memory: {
            totalMB: mb(total),
            usedMB: mb(total - free),
            freeMB: mb(free),
            usedPercent: +(((total - free) / total) * 100).toFixed(1),
            process: {
                rssMB: mb(mem.rss),
                heapUsedMB: mb(mem.heapUsed),
                heapTotalMB: mb(mem.heapTotal),
                externalMB: mb(mem.external),
            },
        },
        disk: await getDisk(),
        eventLoop: {
            lagMeanMs: +(loop.mean / 1e6).toFixed(2),
            lagP99Ms: +(loop.percentile(99) / 1e6).toFixed(2),
            lagMaxMs: +(loop.max / 1e6).toFixed(2),
        },
    };
}

// ---------- JSON API ----------
router.get('/stats', auth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await collect());
});

// ---------- Live dashboard (browser) ----------
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Server Monitor</title>
<style>
  body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:20px}
  h1{font-size:20px;margin:0 0 4px} .sub{color:#94a3b8;font-size:13px;margin-bottom:16px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}
  .card{background:#1e293b;border-radius:12px;padding:16px}
  .card h2{font-size:13px;color:#94a3b8;margin:0 0 10px;text-transform:uppercase;letter-spacing:.05em}
  .big{font-size:28px;font-weight:700}
  .bar{height:8px;background:#334155;border-radius:4px;margin:8px 0;overflow:hidden}
  .fill{height:100%;background:#22c55e;width:0;transition:width .4s}
  .row{display:flex;justify-content:space-between;font-size:13px;padding:2px 0;color:#cbd5e1}
  .err{color:#f87171}
</style></head><body>
<h1>Server Monitor</h1><div class="sub" id="meta">loading...</div>
<div class="grid" id="grid"></div>
<script>
var key = new URLSearchParams(location.search).get('key');
var url = '/monitor/stats' + (key ? '?key=' + encodeURIComponent(key) : '');
function color(p){ return p > 85 ? '#ef4444' : p > 65 ? '#f59e0b' : '#22c55e'; }
function bar(p){ return '<div class="bar"><div class="fill" style="width:'+p+'%;background:'+color(p)+'"></div></div>'; }
function row(a,b){ return '<div class="row"><span>'+a+'</span><span>'+b+'</span></div>'; }
function fmt(s){ var d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60); return d+'d '+h+'h '+m+'m'; }
function card(t,body){ return '<div class="card"><h2>'+t+'</h2>'+body+'</div>'; }

async function tick(){
  try{
    var r = await fetch(url,{cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    var d = await r.json();
    document.getElementById('meta').textContent =
      d.server.hostname+' | '+d.server.platform+' | Node '+d.server.nodeVersion+' | PID '+d.server.pid+' | '+new Date(d.timestamp).toLocaleTimeString();
    var h = '';
    h += card('CPU (system)', '<div class="big">'+d.cpu.systemUsagePercent+'%</div>'+bar(d.cpu.systemUsagePercent)+
      row('This Node process', d.cpu.processUsagePercent+'%')+row('Cores', d.cpu.cores)+row('Load avg (1/5/15m)', d.cpu.loadAvg.join(' / ')));
    h += card('RAM (system)', '<div class="big">'+d.memory.usedPercent+'%</div>'+bar(d.memory.usedPercent)+
      row('Used', d.memory.usedMB+' MB')+row('Free', d.memory.freeMB+' MB')+row('Total', d.memory.totalMB+' MB'));
    h += card('Node process memory', '<div class="big">'+d.memory.process.rssMB+' MB</div>'+
      row('Heap used', d.memory.process.heapUsedMB+' MB')+row('Heap total', d.memory.process.heapTotalMB+' MB')+row('External', d.memory.process.externalMB+' MB'));
    if(d.disk){
      h += card('Disk', '<div class="big">'+d.disk.usedPercent+'%</div>'+bar(d.disk.usedPercent)+
        row('Used', d.disk.usedGB+' GB')+row('Free', d.disk.freeGB+' GB')+row('Total', d.disk.totalGB+' GB'));
    }
    h += card('Event loop lag', '<div class="big">'+d.eventLoop.lagP99Ms+' ms</div>'+
      row('Mean', d.eventLoop.lagMeanMs+' ms')+row('Max', d.eventLoop.lagMaxMs+' ms'));
    h += card('Uptime', row('Process', fmt(d.server.uptimeProcessSec))+row('System', fmt(d.server.uptimeSystemSec)));
    document.getElementById('grid').innerHTML = h;
  }catch(e){
    document.getElementById('meta').innerHTML = '<span class="err">Error: '+e.message+'</span>';
  }
}
tick(); setInterval(tick, 2000);
</script></body></html>`;

router.get('/', auth, (req, res) => {
    // helmet ka default CSP inline script block karta hai, isliye sirf is page ke liye relax kiya
    res.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'"
    );
    res.type('html').send(html);
});

module.exports = router;