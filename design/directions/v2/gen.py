import os, datetime

OUT = '/tmp/dir/screens'
os.makedirs(OUT, exist_ok=True)

L = [
    ("Mathematics", "Determinants", "Introduction", "Sachin Jakhar Sir", "M"),
    ("Physics", "Electrostatics", "Charge", "Saleem Ahmad Sir", "P"),
    ("Physical Chemistry", "Solutions", "Binary Solution Concentration Terms", "Mohan Singh Sir", "C"),
]

def rows(items=None, idx_style="num"):
    items = items or L
    out = []
    for i, (subj, ch, topic, fac, initial) in enumerate(items):
        idx = f"{i+1:02d}" if idx_style == "num" else ["I", "II", "III", "IV", "V"][i]
        out.append(f'''<div class="row"><div class="idx">{idx}</div>
      <div class="rmain"><div class="subj">{subj}</div><div class="rt">{topic}</div><div class="rm">{ch} · {fac}</div></div>
      <div class="orb" data-s="{subj[0]}">{initial if idx_style=="orb" else ""}</div></div>''')
    return "\n".join(out)

def alarm(note="77 missed days · 24 off days taken · 30.2 a day clears them by 06 Mar"):
    return f'''<div class="alarm"><div class="an">326</div><div class="al">Overdue lectures</div><div class="as">{note}</div></div>'''

def facts(items):
    return '<div class="facts">' + "".join(
        f'<div class="fact"><div class="fk">{k}</div><div class="fv">{v}</div><div class="fs">{s}</div></div>'
        for k, v, s in items) + '</div>'

def sec(title, right, body, cls=""):
    return f'<div class="sec {cls}"><div class="sech"><span>{title}</span><span>{right}</span></div>{body}</div>'

# ---------- screen bodies ----------
def today(idx_style):
    return f'''
  <div class="topbar"><span>Thu 10 Dec 2026</span><span>0/5 done</span></div>
  <div class="hero">
    <div class="hk">Next up · Lecture 1</div>
    <h1 class="htitle">Introduction</h1>
    <div class="hsub">Mathematics · Determinants · Sachin Jakhar Sir</div>
    <div class="tag">Overdue</div>
    <div class="cta"><span>Open lecture</span><span class="arw">→</span></div>
  </div>
  {sec("Today", "5 lectures · 5 overdue", '<div class="rows">' + rows(idx_style=idx_style) + '</div>')}
  {alarm()}
  {facts([("Overall","0%","0 of 392"),("Needed","30.2","a day"),("Finish","06 Mar","13 study days")])}
'''

def routine(idx_style):
    blocks = [
        ("12:00 PM", "Study Block 1", "Slot 1: Mathematics — Determinants", "Now"),
        ("01:00 PM", "Practice — PYQs & DPP", "45 min", ""),
        ("07:30 PM", "Study Block 2", "Slot 3: Physics — Electrostatics", ""),
    ]
    r = "".join(f'''<div class="row"><div class="idx">{t}</div>
      <div class="rmain"><div class="rt">{n}</div><div class="rm">{s}</div></div>
      {f'<div class="tag2">{b}</div>' if b else '<div class="orb"></div>'}</div>''' for t, n, s, b in blocks)
    return f'''
  <div class="topbar"><span>Daily Routine</span><span>17 blocks</span></div>
  <h1 class="title">Daily Routine</h1>
  <div class="sub">Thursday, 10 December 2026 · 8:00 AM – 12:50 AM</div>
  {facts([("Behind","326","lectures pending"),("Needed","30.2","per day"),("Your pace","0.0","per day"),("Blocks","0/17","marked today")])}
  <div class="hero tight">
    <div class="hk">Next up</div>
    <h1 class="htitle sm">Mathematics — Determinants</h1>
    <div class="hsub">Introduction · Sachin Jakhar Sir</div>
    <div class="cta"><span>Start now</span><span class="arw">→</span></div>
  </div>
  {sec("Today's blocks", "17 blocks", '<div class="rows">' + r + '</div>')}
'''

def calendar(idx_style):
    first = datetime.date(2026, 12, 1)
    start = first - datetime.timedelta(days=(first.weekday() + 1) % 7)
    cells = []
    for w in range(5):
        for i in range(7):
            d = start + datetime.timedelta(days=w * 7 + i)
            out = d.month != 12
            today = d == datetime.date(2026, 12, 10)
            off = d.weekday() in (5, 6) and not out
            dots = ""
            if not out and not off:
                dots = '<div class="dots"><i></i><i></i><i></i></div>'
            cells.append(f'<div class="cell{" out" if out else ""}{" today" if today else ""}">'
                         f'<div class="dn">{d.day}</div>{"<div class=off>OFF</div>" if off else dots}</div>')
    grid = '<div class="calgrid">' + "".join(cells) + '</div>'
    return f'''
  <div class="topbar"><span>Calendar</span><span>December 2026</span></div>
  <h1 class="title">December 2026</h1>
  <div class="sub">95 lectures · 0 done · 4 off</div>
  <div class="calhead"><span class="cbtn">‹</span><span class="cbtn wide">Today</span><span class="cbtn">›</span></div>
  <div class="dow">{"".join(f"<span>{d}</span>" for d in ["S","M","T","W","T","F","S"])}</div>
  {grid}
  {sec("Thursday, 10 December 2026", "5 lectures", '<div class="rows">' + rows(idx_style=idx_style) + '</div>')}
  <div class="footnote">Backlog shifted to this day</div>
'''

def schedule(idx_style):
    return f'''
  <div class="topbar"><span>Schedule</span><span>392 lectures · 326 overdue</span></div>
  <h1 class="title">Master Schedule</h1>
  <div class="sub">392 lectures · 326 overdue</div>
  <div class="controls"><span class="chip on">Current</span><span class="chip">Original</span><span class="chip">Filters</span><span class="chip">Open all</span></div>
  <div class="search">Chapter, topic, faculty, lecture…</div>
  {sec("10 Dec 2026 · Thu", "5 overdue", '<div class="rows">' + rows(idx_style=idx_style) + '</div>', "day")}
  <div class="dayhead"><span>11 Dec 2026 · Fri</span><span>5 overdue</span></div>
  <div class="dayhead"><span>12 Dec 2026 · Sat</span><span>5 overdue</span></div>
  <div class="dayhead"><span>14 Dec 2026 · Mon</span><span>5 overdue</span></div>
  <div class="more">Show more days (74 left)</div>
'''

def subjects(idx_style):
    cards = [
        ("Mathematics", "135 lectures · 15 chapters", "0", "135", "0/15", "Determinants", "Full lectures"),
        ("Chemistry", "118 lectures · 16 chapters", "0", "118", "0/16", "Solutions", "Full lectures"),
        ("Physics", "139 lectures · 15 chapters", "0", "139", "0/15", "Electrostatics", "Full lectures"),
    ]
    body = ""
    for name, meta, done, left, ch, now, strat in cards:
        body += f'''<div class="scard">
      <div class="sctop"><div class="scname">{name}</div><div class="scmeta">{meta}</div></div>
      <div class="scstats"><div><span class="scv">{done}</span><span class="sck">done</span></div><div><span class="scv">{left}</span><span class="sck">left</span></div><div><span class="scv">{ch}</span><span class="sck">chapters</span></div></div>
      <div class="scnow"><span class="scl">Now</span><span class="scnt">{now}</span><span class="scs">{strat}</span></div>
    </div>'''
    return f'''
  <div class="topbar"><span>Subjects</span><span>3 subjects</span></div>
  <h1 class="title">Subjects</h1>
  <div class="sub">Mathematics · Chemistry · Physics</div>
  {facts([("Lectures","392","in this batch"),("Completed","0%","0 done"),("Remaining","392","lectures left"),("Subjects","3","with a plan")])}
  {sec("Your subjects", "0% complete", '<div class="scards">' + body + '</div>')}
'''

def statistics(idx_style):
    subj_rows = "".join(f'''<div class="lrow"><i class="ld" data-s="{n[0]}"></i><span class="ln">{n}</span><span class="lv">0/{t}</span><span class="lr">{t} left</span></div>'''
        for n, t in [("Mathematics",135),("Chemistry",118),("Physics",139)])
    fac = "".join(f'''<div class="lrow"><span class="ln">{n}</span><span class="lv">0/{t}</span></div>'''
        for n, t in [("Saleem Ahmad Sir",139),("Sachin Jakhar Sir",135),("Rohit Agarwal Sir",57),("Amitabh Sharma Sir",32),("Mohan Singh Sir",29)])
    branches = "".join(f'<span class="br"><i data-s="{n[0]}"></i>{n} <b>0/{t}</b> 0%</span>' for n, t in [("Physical",29),("Organic",57),("Inorganic",32)])
    bars = "".join(f'''<div class="bar"><span class="bl">P{i+1}</span><div class="btrack"><div class="bfill" style="width:1%"></div></div><span class="bn">{n}</span><span class="bp">0%</span></div>'''
        for i, n in enumerate([10,36,80,266]))
    return f'''
  <div class="topbar"><span>Statistics</span><span>0/392</span></div>
  <h1 class="title">Statistics</h1>
  <div class="sub">392 lectures · 46 chapters · 91 study days</div>
  <div class="hero">
    <div class="hk">Where you stand</div>
    <div class="bigpct">0<span>%</span></div>
    <div class="hsub">392 lectures left · 30.2 a day clears them by 06 Mar</div>
    {facts([("Needed","30.2/day",""),("Your pace","0.0/day",""),("Study days","13","")])}
  </div>
  {alarm()}
  {sec("Consistency", "0 active days in 70", '<div class="note">No completed lectures yet in the last 70 days, so there is nothing to plot. Mark a lecture done and this becomes a 70-day strip of what you actually did.</div>')}
  {sec("The plan", "", facts([("Chapters done","0/46",""),("Estimated finish","06 Mar",""),("Days to final","86",""),("Off days","24","")]))}
  {sec("Lectures by subject", "", '<div class="list">' + subj_rows + '</div>')}
  {sec("Chemistry branches", "", '<div class="branches">' + branches + '</div>')}
  {sec("Phases", "392 lectures", '<div class="bars">' + bars + '</div>')}
  {sec("Faculty", "", '<div class="list">' + fac + '</div>')}
'''

SCREENS = [
    ("01-today", today), ("02-routine", routine), ("03-calendar", calendar),
    ("04-schedule", schedule), ("05-subjects", subjects), ("06-statistics", statistics),
]

BASE_CSS = '''
*{margin:0;padding:0;box-sizing:border-box;-webkit-font-smoothing:antialiased}
@font-face{font-family:SG;src:url(../sg.woff2) format('woff2');font-weight:300 700}
body{width:390px;background:var(--bg);color:var(--ink);font-family:var(--fb);overflow:hidden;position:relative}
.wrap{padding:0 16px 26px}
.topbar{display:flex;justify-content:space-between;align-items:center;padding:16px 2px 0;font-size:9.5px;letter-spacing:.2em;text-transform:uppercase;color:var(--ink3);font-family:var(--fb)}
.title{font-family:var(--fh);font-size:var(--ts);line-height:1.02;font-weight:var(--hw);letter-spacing:var(--tk);margin-top:14px}
.sub{margin-top:7px;font-size:11.5px;color:var(--ink2);font-family:var(--fb)}
.hero{margin-top:16px;position:relative;overflow:hidden;padding:20px;border-radius:var(--rh);background:var(--herobg);border:var(--herob);box-shadow:var(--heros)}
.hero.tight{padding:16px 18px}
.hk{font-size:9px;letter-spacing:.24em;text-transform:uppercase;color:var(--hk);font-family:var(--fb)}
.htitle{margin-top:10px;font-family:var(--fh);font-size:44px;line-height:.96;font-weight:var(--hw);letter-spacing:var(--tk)}
.htitle.sm{font-size:26px;line-height:1.05}
.hsub{margin-top:9px;font-size:11.5px;color:var(--ink2);line-height:1.45}
.bigpct{font-family:var(--fh);font-size:66px;line-height:.9;font-weight:var(--hw);letter-spacing:var(--tk);margin-top:8px}
.bigpct span{font-size:24px;color:var(--ink3)}
.tag{display:inline-block;margin-top:13px;padding:4px 10px;font-size:9px;letter-spacing:.2em;text-transform:uppercase;border-radius:var(--rt);background:var(--tagbg);color:var(--tagink);border:var(--tagb);font-family:var(--fb)}
.tag2{font-size:8.5px;letter-spacing:.18em;text-transform:uppercase;color:var(--accent);border:1px solid var(--accent);padding:3px 7px;border-radius:var(--rt)}
.cta{margin-top:18px;display:flex;align-items:center;justify-content:space-between;padding:15px 16px;border-radius:var(--rc);background:var(--ctabg);color:var(--ctaink);font-weight:700;font-size:14px;box-shadow:var(--ctas);font-family:var(--fb)}
.arw{font-size:15px}
.sec{margin-top:24px}
.sech{display:flex;justify-content:space-between;align-items:baseline;padding-bottom:9px;border-bottom:var(--rule);font-size:9px;letter-spacing:.24em;text-transform:uppercase;color:var(--ink3);font-family:var(--fb)}
.rows{margin-top:2px}
.row{display:grid;grid-template-columns:var(--rowcol);gap:11px;align-items:center;padding:14px 0;border-bottom:var(--rowrule)}
.row:last-child{border-bottom:0}
.idx{font-size:9.5px;color:var(--ink3);letter-spacing:.1em;font-family:var(--fb)}
.subj{font-size:8.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--subjc);font-family:var(--fb)}
.rt{margin-top:5px;font-family:var(--fh);font-size:17px;font-weight:var(--rw);letter-spacing:-.02em;line-height:1.14;color:var(--ink)}
.rm{margin-top:5px;font-size:10.5px;color:var(--ink3);font-family:var(--fb)}
.orb{width:24px;height:24px;border-radius:var(--orb);display:grid;place-items:center;font-size:10px;font-weight:700;background:var(--orbbg);color:var(--orbink);font-family:var(--fb)}
.alarm{margin-top:22px;padding:20px;border-radius:var(--rh);background:var(--alarmbg);border:var(--alarmb);box-shadow:var(--alarms)}
.an{font-family:var(--fh);font-size:58px;line-height:.9;font-weight:var(--hw);letter-spacing:var(--tk);color:var(--bad)}
.al{margin-top:8px;font-size:9px;letter-spacing:.26em;text-transform:uppercase;color:var(--ink3);font-family:var(--fb)}
.as{margin-top:8px;font-size:10.5px;color:var(--ink3);line-height:1.5}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:0;margin-top:18px;border-top:var(--rule);padding-top:14px}
.hero .facts{border-top:var(--rule);margin-top:16px}
.fact{padding-right:10px;border-right:var(--vrule)}
.fact:last-child{border-right:0;padding-left:12px}
.fact:first-child{padding-left:0}
.fk{font-size:7.5px;letter-spacing:.22em;text-transform:uppercase;color:var(--ink3);font-family:var(--fb)}
.fv{margin-top:6px;font-family:var(--fh);font-size:22px;font-weight:var(--hw);letter-spacing:var(--tk);color:var(--ink);white-space:nowrap}
.fs{margin-top:3px;font-size:9px;color:var(--ink3)}
.note{font-size:11.5px;line-height:1.55;color:var(--ink2);padding-top:10px}
.list{padding-top:6px}
.lrow{display:flex;align-items:center;gap:9px;padding:9px 0;border-bottom:var(--rowrule);font-size:11.5px}
.lrow:last-child{border-bottom:0}
.ld{width:7px;height:7px;border-radius:50%;background:var(--subjc)}
.ln{color:var(--ink);font-family:var(--fb)}
.lv{margin-left:auto;color:var(--ink2);font-variant-numeric:tabular-nums;font-family:var(--fb)}
.lr{width:56px;text-align:right;color:var(--ink3);font-size:10px;font-family:var(--fb)}
.branches{display:flex;flex-wrap:wrap;gap:8px;padding-top:12px}
.br{display:inline-flex;align-items:center;gap:6px;font-size:10px;color:var(--ink2);padding:6px 9px;border:var(--tagb);border-radius:var(--rt);font-family:var(--fb)}
.br i{width:5px;height:5px;border-radius:50%;background:var(--subjc)}
.bars{padding-top:12px}
.bar{display:grid;grid-template-columns:24px 1fr 34px 30px;gap:9px;align-items:center;padding:6px 0;font-size:10px;color:var(--ink3);font-family:var(--fb)}
.btrack{height:5px;border-radius:3px;background:var(--track);overflow:hidden}
.bfill{height:100%;background:var(--accent)}
.bn{text-align:right;color:var(--ink2)}
.bp{text-align:right}
.calhead{display:flex;align-items:center;gap:8px;margin-top:16px}
.cbtn{display:grid;place-items:center;min-width:34px;height:32px;padding:0 10px;border:var(--tagb);border-radius:var(--rt);color:var(--ink2);font-size:12px;font-family:var(--fb)}
.cbtn.wide{margin:0 auto;font-size:11px;letter-spacing:.12em;text-transform:uppercase}
.dow{display:grid;grid-template-columns:repeat(7,1fr);margin-top:14px;font-size:8px;letter-spacing:.18em;color:var(--ink3);text-align:center;font-family:var(--fb)}
.calgrid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:8px}
.cell{min-height:52px;padding:6px 4px;border-radius:var(--rc);border:var(--tagb);text-align:center}
.cell.out{opacity:.25;border:0}
.cell .dn{font-size:11.5px;font-family:var(--fb);color:var(--ink)}
.cell.today{border:1px solid var(--accent);background:var(--celltoday)}
.cell.today .dn{color:var(--accent);font-weight:700}
.off{font-size:7px;letter-spacing:.14em;color:var(--ink3);margin-top:4px;font-family:var(--fb)}
.dots{display:flex;gap:2px;justify-content:center;margin-top:6px}
.dots i{width:3px;height:3px;border-radius:50%;background:var(--subjc);opacity:.8}
.footnote{margin-top:14px;font-size:10px;color:var(--bad);font-family:var(--fb)}
.controls{display:flex;gap:7px;margin-top:14px;flex-wrap:wrap}
.chip{font-size:10px;letter-spacing:.06em;padding:7px 11px;border:var(--tagb);border-radius:var(--rt);color:var(--ink2);font-family:var(--fb)}
.chip.on{border-color:var(--accent);color:var(--accent)}
.search{margin-top:10px;height:34px;display:flex;align-items:center;padding:0 12px;border:var(--tagb);border-radius:var(--rc);font-size:11px;color:var(--ink3);font-family:var(--fb)}
.dayhead{display:flex;justify-content:space-between;align-items:baseline;margin-top:18px;padding-bottom:8px;border-bottom:var(--rule);font-size:11px;color:var(--ink);font-family:var(--fb)}
.dayhead span:last-child{font-size:10px;color:var(--bad)}
.more{margin-top:16px;text-align:center;font-size:10.5px;color:var(--ink3);padding:12px;border:var(--tagb);border-radius:var(--rc);font-family:var(--fb)}
.scards{display:flex;flex-direction:column;gap:10px;padding-top:12px}
.scard{padding:15px;border-radius:var(--rh);border:var(--tagb);background:var(--cardbg);box-shadow:var(--cards)}
.sctop{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.scname{font-family:var(--fh);font-size:17px;font-weight:var(--rw);letter-spacing:-.02em}
.scmeta{font-size:9.5px;color:var(--ink3);font-family:var(--fb)}
.scstats{display:grid;grid-template-columns:repeat(3,1fr);margin-top:12px;padding-top:10px;border-top:var(--rule)}
.scv{display:block;font-family:var(--fh);font-size:18px;font-weight:var(--hw);letter-spacing:var(--tk)}
.sck{display:block;margin-top:2px;font-size:8px;letter-spacing:.18em;text-transform:uppercase;color:var(--ink3);font-family:var(--fb)}
.scnow{display:flex;align-items:center;gap:8px;margin-top:12px;padding-top:10px;border-top:var(--rule);font-size:10px;font-family:var(--fb)}
.scl{font-size:8px;letter-spacing:.2em;text-transform:uppercase;color:var(--ink3)}
.scnt{color:var(--ink2)}
.scs{margin-left:auto;color:var(--ink3);font-size:9.5px}
'''

# ---- direction skins ----
A_CSS = '''
:root{--bg:#07060A;--ink:#EDE9F2;--ink2:#A79EB4;--ink3:#6E667A;--accent:#FF8A3D;--bad:#FF5468;
--fh:SG,Helvetica,Arial,sans-serif;--fb:SG,Helvetica,Arial,sans-serif;--hw:600;--tk:-.045em;--ts:40px;
--rh:4px;--rc:3px;--rt:2px;--orb:50%;--rowcol:26px 1fr auto;--rw:600;
--herobg:radial-gradient(120% 100% at 78% 6%,rgba(255,138,61,.30) 0%,rgba(255,138,61,0) 58%),radial-gradient(90% 80% at 8% 100%,rgba(198,32,58,.35) 0%,rgba(198,32,58,0) 62%),linear-gradient(168deg,#1A1114 0%,#0B0810 64%,#07060A 100%);
--herob:0;--heros:inset 0 0 0 1px rgba(255,255,255,.07),0 40px 90px -50px rgba(255,110,60,.55);
--hk:#FF8A3D;--subjc:#FF8A3D;--tagbg:rgba(255,138,61,.07);--tagink:#FFB27A;--tagb:1px solid rgba(255,138,61,.32);
--ctabg:linear-gradient(100deg,#FF8A3D,#E0472F);--ctaink:#120A06;--ctas:0 18px 44px -18px rgba(255,110,60,.85),inset 0 1px 0 rgba(255,255,255,.45);
--rule:1px solid rgba(255,255,255,.10);--rowrule:1px solid rgba(255,255,255,.07);--vrule:1px solid rgba(255,255,255,.07);
--alarmbg:linear-gradient(120deg,rgba(198,32,58,.20),rgba(198,32,58,0) 70%);--alarmb:1px solid rgba(226,59,78,.35);--alarms:0 30px 70px -50px rgba(226,59,78,.9);
--orbbg:transparent;--orbink:transparent;--track:rgba(255,255,255,.10);--celltoday:rgba(255,138,61,.10);--cardbg:transparent;--cards:none}
.grain{position:fixed;inset:0;opacity:.42;pointer-events:none;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/></filter><rect width='120' height='120' filter='url(%23n)' opacity='.35'/></svg>");mix-blend-mode:overlay}
.hero:after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 120px 30px rgba(0,0,0,.75);pointer-events:none}
.htitle{text-shadow:0 24px 60px rgba(0,0,0,.85),0 0 60px rgba(255,138,61,.20)}
.orb{background:var(--subjc)!important;box-shadow:0 0 14px var(--subjc)}
.scard{background:rgba(255,255,255,.03)}
'''

B_CSS = '''
:root{--bg:#14110D;--ink:#F3EDE1;--ink2:#A79880;--ink3:#8A7C68;--accent:#C8A45E;--bad:#E08A62;
--fh:'DejaVu Serif',Georgia,serif;--fb:SG,'DejaVu Sans',sans-serif;--hw:400;--tk:-.03em;--ts:40px;
--rh:0;--rc:0;--rt:0;--orb:0;--rowcol:30px 1fr auto;--rw:400;
--herobg:none;--herob:0;--heros:none;--hk:#C8A45E;--subjc:#C8A45E;
--tagbg:none;--tagink:#D9825E;--tagb:1px solid rgba(243,237,225,.24);
--ctabg:none;--ctaink:#F3EDE1;--ctas:none;
--rule:1px solid rgba(243,237,225,.22);--rowrule:1px solid rgba(243,237,225,.13);--vrule:1px solid rgba(243,237,225,.13);
--alarmbg:none;--alarmb:0;--alarms:none;
--orbbg:transparent;--orbink:transparent;--track:rgba(243,237,225,.18);--celltoday:transparent;--cardbg:none;--cards:none}
.wrap{padding:0 20px 28px}
.topbar{border-bottom:2px solid #F3EDE1;padding:18px 0 12px;font-size:8.5px;letter-spacing:.26em;color:#B7A98F}
.title{margin-top:16px}
.hero{border-top:1px solid rgba(243,237,225,.22);border-bottom:3px double rgba(243,237,225,.32);border-radius:0;padding:18px 0 20px}
.htitle{font-size:38px}
.cta{border-top:1px solid #F3EDE1;border-bottom:1px solid #F3EDE1;border-radius:0;padding:14px 0;background:none;font-size:11px;letter-spacing:.22em;text-transform:uppercase;font-weight:400}
.tag{border:0;padding:0;font-style:italic;letter-spacing:0;text-transform:none;font-size:11.5px;background:none}
.tag2{border:0;padding:0;font-style:italic;letter-spacing:0;text-transform:none;color:#D9825E;font-size:10.5px}
.orb{display:none}
.idx{font-style:normal;font-size:11px;color:#8A7C68}
.subj{color:#C8A45E}
.rm{font-style:italic;color:#A79880}
.sech{border-bottom:1px solid rgba(243,237,225,.22)}
.alarm{border-top:2px solid #D9825E;border-bottom:2px solid #D9825E;padding:20px 0;margin-top:26px}
.an{font-size:70px}
.fv{font-size:21px}
.scard{border:0;border-top:1px solid rgba(243,237,225,.22);border-radius:0;padding:14px 0}
.scards{gap:0}
.br{border:0;padding:0;color:#A79880}
.cell{border:0;border-bottom:1px solid rgba(243,237,225,.10);border-radius:0}
.chip{border:0;padding:6px 0;letter-spacing:.16em;text-transform:uppercase;font-size:9px;color:#B7A98F}
.chip.on{color:#F3EDE1;border-bottom:1px solid #F3EDE1}
.search{border:0;border-bottom:1px solid rgba(243,237,225,.22);border-radius:0;padding:0 2px;font-style:italic}
.more{border:0;border-top:1px solid rgba(243,237,225,.22);border-radius:0;padding:12px 0}
.cbtn{border:0;border-bottom:1px solid rgba(243,237,225,.22);border-radius:0}
'''

C_CSS = '''
:root{--bg:#0A0A18;--ink:#F2F3FF;--ink2:rgba(242,243,255,.66);--ink3:rgba(242,243,255,.48);--accent:#8E7BFF;--bad:#FF7CB6;
--fh:SG,Helvetica,Arial,sans-serif;--fb:SG,Helvetica,Arial,sans-serif;--hw:600;--tk:-.035em;--ts:36px;
--rh:24px;--rc:16px;--rt:999px;--orb:12px;--rowcol:34px 1fr auto;--rw:600;
--herobg:rgba(255,255,255,.07);--herob:1px solid rgba(255,255,255,.16);
--heros:0 30px 70px -40px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,255,255,.30);
--hk:rgba(242,243,255,.62);--subjc:rgba(242,243,255,.58);
--tagbg:rgba(255,124,182,.16);--tagink:#FFC2E0;--tagb:1px solid rgba(255,124,182,.42);
--ctabg:linear-gradient(100deg,#7C5CFF 0%,#9B6BFF 45%,#34E0C8 130%);--ctaink:#080714;
--ctas:0 22px 50px -22px rgba(124,92,255,.95),inset 0 1px 0 rgba(255,255,255,.5);
--rule:1px solid rgba(255,255,255,.13);--rowrule:1px solid rgba(255,255,255,.09);--vrule:1px solid rgba(255,255,255,.13);
--alarmbg:linear-gradient(120deg,rgba(255,92,170,.22),rgba(124,92,255,.16));--alarmb:1px solid rgba(255,140,200,.34);
--alarms:0 30px 70px -46px rgba(255,92,170,.9),inset 0 1px 0 rgba(255,255,255,.28);
--orbbg:linear-gradient(160deg,rgba(255,255,255,.5),rgba(255,255,255,.15));--orbink:#0A0A18;--track:rgba(255,255,255,.14);--celltoday:rgba(124,92,255,.22);
--cardbg:rgba(255,255,255,.055);--cards:inset 0 1px 0 rgba(255,255,255,.16)}
body{background:
 radial-gradient(90% 46% at 10% 0%,rgba(124,92,255,.55) 0%,rgba(124,92,255,0) 60%),
 radial-gradient(80% 40% at 95% 8%,rgba(52,224,200,.42) 0%,rgba(52,224,200,0) 58%),
 radial-gradient(90% 45% at 70% 96%,rgba(255,92,170,.38) 0%,rgba(255,92,170,0) 60%),
 linear-gradient(170deg,#0B0A1A 0%,#0A0A18 55%,#080713 100%)}
.hero,.alarm,.scard{backdrop-filter:blur(22px) saturate(140%)}
.row{border:1px solid rgba(255,255,255,.12);border-radius:18px;background:rgba(255,255,255,.055);backdrop-filter:blur(14px);margin-bottom:9px;padding:14px 15px;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}
.rows{display:flex;flex-direction:column}
.row:last-child{border-bottom:1px solid rgba(255,255,255,.12)}
.htitle{background:linear-gradient(92deg,#FFFFFF 0%,#C9C4FF 60%,#8FE9DC 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.orb{background:linear-gradient(160deg,#A9C2FF,#7C5CFF)!important;color:#080714!important;font-weight:700}
.orb[data-s="M"]{background:linear-gradient(160deg,#FFD9A0,#D9A24A)!important}
.orb[data-s="C"]{background:linear-gradient(160deg,#A7EEDC,#57BFA2)!important}
.bigpct{background:linear-gradient(92deg,#FFFFFF,#B9B2FF);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.an{color:#FFD1E8;text-shadow:0 0 40px rgba(255,92,170,.7)}
.cell{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.10)}
.br{background:rgba(255,255,255,.06)}
.facts{background:none}
'''

SKINS = {"A": A_CSS, "B": B_CSS, "C": C_CSS}

for d in "ABC":
    for slug, fn in SCREENS:
        body = fn("orb" if d == "C" else "num")
        html = f'''<!doctype html><html><head><meta charset="utf-8"><style>{BASE_CSS}{SKINS[d]}</style></head><body>
{"<div class='grain'></div>" if d == "A" else ""}
<div class="wrap">{body}</div></body></html>'''
        open(f'{OUT}/{d}-{slug}.html', 'w').write(html)
print("wrote", len(os.listdir(OUT)))
