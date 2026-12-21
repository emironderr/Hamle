const { Chess } = exports,
  $ = (id) => document.getElementById(id),
  pieces = PIECES;
const engine = URL.createObjectURL(
  new Blob(
    [
      `self.fetch=async()=>new Response(Uint8Array.from(atob('WASM64'),x=>x.charCodeAt(0)),{headers:{'Content-Type':'application/wasm'}});`,
      atob("JS64"),
    ],
    { type: "text/javascript" },
  ),
);
let histID = "",
  games = [],
  hist = [],
  rev = false,
  worker,
  results = [],
  path = [],
  index = 0,
  chosen,
  mode = -1;
const sample =
  '[Event "Örnek"]\n[White "Beyaz"]\n[Black "Siyah"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1'.replace(
    "1-0",
    "0-1",
  );
const names = {
    n: "at",
    q: "vezir",
    r: "kale",
    b: "fil",
    k: "şah",
    p: "piyon",
  },
  val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function button(parent, t, fn, cls = "") {
  let b = document.createElement("button");
  b.textContent = t;
  b.onclick = fn;
  b.className = cls;
  parent.append(b);
  return b;
}
function msg(t) {
  $("status").textContent = t;
}
function stop() {
  worker?.terminate();
  worker = null;
  $("run").textContent = "Analiz et";
}
function decodeGames(raw, demo = false) {
  let list = [];
  for (let part of raw
    .trim()
    .split(/\n(?=\[Event ")/)
    .slice(0, 100)) {
    try {
      let c = new Chess();
      c.loadPgn(part.trim());
      let h = c.getHeaders(),
        moves = c.history({ verbose: true });
      if (
        !moves.length ||
        (!c.isGameOver() &&
          !/^(1-0|0-1|1\/2-1\/2)$/.test(h.Result) &&
          !/(1-0|0-1|1\/2-1\/2)$/.test(part.trim()))
      )
        continue;
      let clocks = [...part.matchAll(/\[%clk (\d+):(\d+):([\d.]+)\]/g)].map(
        ([, a, b, c]) => 3600 * a + 60 * b + Number(c),
      );
      list.push({
        moves,
        h,
        demo,
        clocks: clocks.length === moves.length ? clocks : [],
      });
    } catch {}
  }
  if (!list.length)
    throw Error(
      "Bitmiş standart oyun bulunamadı. Sonuç bilgisini içeren PGN kullan.",
    );
  return list;
}
function listGames(list) {
  games = list;
  $("games").replaceChildren();
  list.forEach(({ h, demo }, i) =>
    $("games").add(
      new Option(
        (demo ? "Örnek · " : "") +
          [h.White, h.Black].join(" – ") +
          " · " +
          h.Result +
          ((h.UTCDate || h.Date || "").includes("?")
            ? ""
            : " · " +
              (h.UTCDate || h.Date || "") +
              " " +
              (h.UTCTime || "").slice(0, 5) +
              (h.UTCTime ? " UTC" : "")),
        i,
      ),
    ),
  );
}
function parse(raw, demo = false) {
  listGames(decodeGames(raw, demo));
  $("error").textContent = "";
  $("importer").open = false;
  $("dialog").close();
  selectGame();
  navigate("arena");
}
function selectGame() {
  let h, moves;
  try {
    ({ h, moves } = games[+$("games").value]);
  } catch {
    let pos = games.findIndex((g) => g.h.GameId === histID);
    if (pos >= 0) $("games").value = pos;
    alert("Bu oyun okunamadı. PGN dosyasını deneyebilirsin.");
    return;
  }
  histID = h.GameId;
  hist = moves;
  $("side").value =
    h.Black?.toLowerCase() === $("user").value.trim().toLowerCase() ? "b" : "w";
  reset();
}
function label(m, number = true) {
  return (
    (number ? m.before.split(" ")[5] + (m.color === "w" ? ". " : "... ") : "") +
    m.san
  );
}
document.onkeydown = (e) => {
  if (view !== "arena") return;
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (document.querySelector("dialog[open]")) return;
  if (e.code === "Space" && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    play();
  }
  if (e.key === "ArrowLeft") $("prev").click();
  if (e.key === "ArrowRight") $("next").click();
};
$("flip").onclick = () => {
  rev = !rev;
  draw();
};
$("games").onchange = selectGame;
$("side").onchange = reset;
let seqNum = 0;
const nativePending = new Map();
window.hamleAnswer = (id, status, text) => {
  const cb = nativePending.get(id);
  if (cb) cb(status, text);
};
function desktopFetch(kind, key) {
  return new Promise((resolve, reject) => {
    const id = ++seqNum;
    let tm = setTimeout(() => {
      nativePending.delete(id);
      reject(new Error("Lichess zaman aşımı."));
    }, 52000);
    nativePending.set(id, (status, body) => {
      clearTimeout(tm);
      nativePending.delete(id);
      resolve({ ok: status === 200, status, text: async () => body });
    });
    Promise.resolve()
      .then(() => window.hamleRequest(id, kind, key))
      .catch(() => {
        clearTimeout(tm);
        nativePending.delete(id);
        reject(new Error("Masaüstü bağlantısı kurulamadı."));
      });
  });
}
async function load(value) {
  try {
    let match = value
      .trim()
      .match(
        /^https?:\/\/(?:www\.)?lichess\.org\/(?:game\/(?:export\/)?)?([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:[/?#].*)?$/,
      );
    if (match) {
      $("error").textContent = "Lichess’e bağlanılıyor…";
      let r = await desktopFetch("game", match[1]);
      if (!r.ok)
        throw Error(
          "Lichess yanıtı " + r.status + ". PGN dosyasını açabilirsin.",
        );
      value = await r.text();
    }
    parse(value);
  } catch (e) {
    $("error").textContent =
      e instanceof TypeError
        ? "Bağlantı kurulamadı. PGN dosyasını açabilirsin."
        : e.message;
    $("importer").open = true;
  }
}
$("load").onclick = () => load($("pgn").value);
$("file").onchange = async (e) => {
  if (e.target.files.length) load(await e.target.files[0].text());
  e.target.value = "";
};
$("demo").onclick = () => parse(sample, true);
function ask(w, cmd, end) {
  return new Promise((resolve, reject) => {
    let lines = [];
    w.onerror = (e) => reject(Error(e.message || "Motor açılamadı"));
    w.onmessage = ({ data: t }) => {
      let m = t.match(
        /depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+) .* pv (.+)/,
      );
      if (m) {
        let n = +m[4],
          mate = m[3] === "mate";
        lines[m[2] - 1] = {
          v: mate ? Math.sign(n) * (100000 - Math.abs(n)) : n,
          score: mate
            ? (n < 0 ? "−M" : "M") + Math.abs(n)
            : (n > 0 ? "+" : "") + (n / 100).toFixed(2),
          pv: m[5].trim().split(" "),
        };
      }
      if (t.startsWith(end)) resolve(lines);
    };
    w.postMessage(cmd);
  });
}
function windowHist() {
  return hist;
}
async function search(w, i, d, hist = windowHist()) {
  let m = hist[i],
    uci = m.from + m.to + (m.promotion || "");
  async function go(force) {
    w.postMessage("setoption name MultiPV value " + (force ? 1 : 5));
    w.postMessage(
      "position fen " +
        hist[0].before +
        (i
          ? " moves " +
            hist
              .slice(0, i)
              .map((x) => x.lan)
              .join(" ")
          : ""),
    );
    return await ask(
      w,
      "go depth " + d + (force ? " searchmoves " + uci : ""),
      "bestmove",
    );
  }
  let top = await go(false),
    actual = top.find((x) => x.pv[0] === uci) || (await go(true))[0];
  if (!actual || actual.pv[0] !== uci) throw Error("Varyant okunamadı");
  let loss = top[0].v - actual.v;
  if (
    Math.abs(top[0].v) > 90000 &&
    Math.abs(actual.v) > 90000 &&
    Math.sign(top[0].v) === Math.sign(actual.v)
  )
    loss = 0;
  return {
    i,
    d,
    best: top[0].pv[0] === uci,
    loss: Math.max(0, loss),
    lines: [actual, ...top.filter((x) => x.pv[0] !== uci).slice(0, 5)].map(
      (x) => {
        let c = new Chess(m.before),
          moves = [];
        for (let u of x.pv) {
          try {
            moves.push(c.move(u));
          } catch {
            break;
          }
        }
        return { ...x, moves };
      },
    ),
  };
}
const object = {
  k: "şahı",
  q: "veziri",
  b: "fili",
  n: "atı",
  r: "kaleyi",
  p: "piyonu",
};
function targets(m) {
  let c = new Chess(m.after),
    hits = [];
  for (let p of c.board().flat().filter(Boolean)) {
    if (p.color === m.color || !c.attackers(p.square, m.color).includes(m.to))
      continue;
    if (
      p.type === "k" ||
      (val[p.type] >= 3 &&
        (!c.isAttacked(p.square, p.color) ||
          val[p.type] > val[m.promotion || m.piece]))
    )
      hits.push(p.square + " (" + names[p.type] + ")");
  }
  return hits.length > 1
    ? m.to +
        " karesindeki " +
        names[m.promotion || m.piece] +
        " aynı anda şu hedeflere saldırıyor — " +
        hits.join(", ") +
        "."
    : hits.length && !hits[0].includes("şah")
      ? m.to + " karesinden " + hits[0] + " hedef alınıyor."
      : "";
}
function compare(a, b) {
  let threat = a.moves[1],
    alt = b?.moves[0];
  if (!threat || !alt) return "";
  let c = new Chess(alt.after),
    reply;
  try {
    reply = c.move(threat.lan);
  } catch {
    return (
      label(alt) +
      " sonrasında rakip aynı cevabı (" +
      threat.san +
      ") oynayamıyor."
    );
  }
  if (threat.san.includes("#") && !c.isCheckmate())
    return (
      label(alt) +
      " sonrasında " +
      reply.san +
      " mat değil. " +
      c.moves().slice(0, 3).join(" veya ") +
      " ile bu matı önleyebilirsin."
    );
  if (threat.captured && !reply.captured)
    return (
      label(alt) + " sonrasında " + threat.to + " karesinde aynı taşı alamıyor."
    );
  if (threat.san.includes("+") && !c.inCheck())
    return label(alt) + " sonrasında " + reply.san + " artık şah çekmiyor.";
  let capture = c
    .moves({ verbose: true })
    .find((m) => m.captured && m.to === reply.to);
  if (
    capture &&
    !new Chess(threat.after)
      .moves({ verbose: true })
      .some((m) => m.to === reply.to)
  )
    return (
      label(alt) +
      " sonrasında " +
      reply.san +
      " gelirse " +
      capture.san +
      " ile saldıran taşı alabilirsin."
    );
  return "";
}
let focus = 0,
  playing,
  pick,
  trial,
  manual = false,
  seen = false,
  done = 0;
const mine = (i) => hist[i].color === $("side").value,
  tones = ["#baf780", "#65d3ce", "#ffca65", "#ff986a", "#ff707f"],
  grades = ["En iyi", "İyi", "İsabetsiz", "Hata", "Büyük hata"],
  grade = (r) =>
    !r
      ? 1
      : r.best
        ? 0
        : r.loss >= 200
          ? 4
          : r.loss >= 100
            ? 3
            : r.loss >= 50
              ? 2
              : 1;
const dot = (color) => '<i class="dot" style="--tone:' + color + '"></i>';
$("legend").innerHTML = grades
  .map((x, i) => "<span>" + dot(tones[i]) + x + "</span>")
  .join("");
$("open").onclick = () => {
  pause();
  $("importer").open = true;
  $("dialog").showModal();
};
$("close").onclick = () => $("dialog").close();
$("filter").onchange = rail;
$("depth").onchange = reset;
function reset() {
  banner(null);
  $("custom").hidden = false;
  stop();
  pause();
  rev = $("side").value === "b";
  results = [];
  seen = false;
  done = 0;
  $("filter").value = "all";
  $("account").textContent = $("user").value;
  let data = memo.get(current().h.GameId);
  if (data && data[0].d === +$("depth").value && validRec(current(), data)) {
    results = data.map((r) => expand(current(), r));
    done = results.length;
    realAt(0);
    record();
    msg("✓ " + done + " hamle · D" + data[0].d);
    $("run").textContent = "Yenile";
  } else {
    realAt(0);
    scan();
  }
}
async function scan() {
  let d = +$("depth").value,
    w = (worker = new Worker(engine));
  $("run").textContent = "Durdur";
  msg("Motor hazırlanıyor…");
  try {
    await ask(w, "uci", "uciok");
    await ask(w, "isready", "readyok");
    let ids = hist.map((_, i) => i).filter((i) => !results[i]);
    while (ids.length) {
      let priority = actualGame() && results[focus] ? index : focus;
      let i = ids.includes(priority)
        ? ids.splice(ids.indexOf(priority), 1)[0]
        : ids.shift();
      msg(
        done + " / " + hist.length + "  ·  " + label(hist[i]) + " inceleniyor",
      );
      let r = await search(w, i, d);
      if (worker !== w) return;
      results[i] = r;
      done++;
      if (mine(i) && hist.every((_, j) => !mine(j) || results[j]))
        banner(snapshot());
      rail();
      if (i === focus && !manual && !(actualGame() && !index)) {
        render();
        draw();
      }
    }
    cache(current(), results.map(pack));
    record();
    dashboard();
    stop();
    $("run").textContent = "Yenile";
    msg("✓ " + done + " hamle incelendi · D" + d);
  } catch (e) {
    if (worker === w) {
      stop();
      msg("Analiz durdu · " + e.message);
      console.error(e);
    }
  }
}
$("run").onclick = () => {
  if (worker) {
    pause();
    stop();
    $("run").textContent = "Sürdür";
    msg(done + " / " + hist.length + " · Duraklatıldı");
  } else if (done === hist.length) {
    results = [];
    done = 0;
    realAt(0);
    scan();
  } else scan();
};
// Lichess-inspired accuracy, evaluated at the same root for each candidate.
const winning = (cp) =>
  100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))));
function moveAccuracy(r) {
  const played = r.lines[0].v,
    preferred = r.best ? played : (r.lines[1]?.v ?? played);
  const drop = Math.max(0, winning(preferred) - winning(played));
  return Math.min(
    100,
    Math.max(0, 103.16681 * Math.exp(-0.043544154 * drop) - 2.166925),
  );
}
const pct = (x) => (x == null ? "—" : "%" + x.toFixed(1).replace(".", ","));
function calculate(hist, results) {
  let scores = {};
  let totals = { w: [], b: [] },
    series = [],
    width = Math.min(8, Math.max(2, Math.floor(hist.length / 10)));
  hist.forEach((m, i) => {
    let r = results[i];
    if (!r) return;
    let signed = m.color === "w" ? 1 : -1;
    let before = winning(
      signed * (r.best ? r.lines[0] : r.lines[1] || r.lines[0]).v,
    );
    if (!i || !results[i - 1]) series = [before];
    series.push(winning(signed * r.lines[0].v));
    if (series.length > width) series.shift();
    let mean = series.reduce((a, b) => a + b, 0) / series.length;
    let sd = Math.sqrt(
      series.reduce((a, b) => a + (b - mean) ** 2, 0) / series.length,
    );
    totals[m.color].push([moveAccuracy(r), Math.max(0.5, Math.min(12, sd))]);
  });
  for (let color of ["w", "b"]) {
    let rows = totals[color],
      n = rows.length,
      weight = 0,
      total = 0,
      inv = 0;
    for (let [a, w] of rows) {
      weight += w;
      total += a * w;
      inv += 1 / a;
    }
    let value = n ? (total / weight + n / inv) / 2 : null;
    scores[color] = value;
  }
  return scores;
}
function reportAccuracy() {
  let scores = calculate(hist, results);
  for (let color of ["w", "b"]) {
    let n = results.filter((r) => hist[r.i].color === color).length,
      value = scores[color];
    let el = $("accuracy-" + color);
    if (!el) continue;
    el.textContent =
      (color === $("side").value ? "Sen" : "Rakip") + " · " + pct(value);
    el.title = n + " hamle hesaplandı";
    el.classList.toggle("own", color === $("side").value);
  }
  $("accTitle").textContent =
    done === hist.length ? "Maç doğruluğu" : "Geçici doğruluk";
  $("accCount").textContent = done + " / " + hist.length;
}

function rail(scroll = false) {
  reportAccuracy();
  let el = $("moves"),
    pos = el.scrollTop;
  el.replaceChildren();
  $("prog").value = done / hist.length;
  let row,
    filter = $("filter").value,
    critical = results.filter((r) => mine(r.i) && r.loss >= 50),
    count = results.filter((r) => mine(r.i)).length;
  $("summary").textContent =
    count + " hamlen incelendi · " + critical.length + " kritik";
  hist.forEach((m, i) => {
    let r = results[i],
      n = m.before.split(" ")[5];
    if (
      (filter === "mine" && !mine(i)) ||
      (filter === "bad" && (!mine(i) || !r || r.loss < 50))
    )
      return;
    if (!row || row.dataset.n !== n) {
      row = document.createElement("div");
      row.className = "pair";
      row.dataset.n = n;
      row.innerHTML = "<small>" + n + "</small>";
      el.append(row);
    }
    let b = button(
      row,
      m.san,
      () => choose(i),
      focus === i && (!actualGame() || index) ? "active" : "",
    );
    b.style.gridColumn = m.color === "w" ? 2 : 3;
    if (r) {
      b.innerHTML += dot(tones[grade(r)]);
      b.title =
        grades[grade(r)] +
        " · " +
        pct(moveAccuracy(r)) +
        " · " +
        r.lines[0].score;
    }
  });
  if (!el.childElementCount) el.textContent = "Henüz kritik hamle yok.";
  el.scrollTop = pos;
  let active = el.querySelector(".active");
  if (scroll && active)
    el.scrollTop =
      active.offsetTop - el.firstChild.offsetTop - el.clientHeight / 2;
  let x = (i) => 5 + (i * 290) / Math.max(1, hist.length - 1),
    y = (i) =>
      40 - 34 * Math.tanh((results[i].lines[0].v * (mine(i) ? 1 : -1)) / 350);
  let pts = results
    .filter(Boolean)
    .map((r) => x(r.i) + "," + y(r.i))
    .join(" ");
  $("chart").innerHTML =
    '<svg viewBox="0 0 300 80" preserveAspectRatio="none"><rect width="300" height="40" fill="#26382b"/><rect y="40" width="300" height="40" fill="#392728"/><path d="M0 40H300" stroke="#abb5a3" stroke-dasharray="4 3"/><polyline points="' +
    pts +
    '" fill="none" stroke="#a1fbe4" stroke-width="2.5"/><path d="M' +
    x(focus) +
    ' 0v80" stroke="#ffffff"/>' +
    results
      .filter(Boolean)
      .map(
        (r) =>
          '<circle cx="' +
          x(r.i) +
          '" cy="' +
          y(r.i) +
          '" r="' +
          (r.i === focus ? 5 : 2.6) +
          '" fill="' +
          tones[grade(r)] +
          '"/>',
      )
      .join("") +
    "</svg>";
  $("score").textContent =
    actualGame() && !index
      ? "Başlangıç"
      : results[focus]
        ? signed(results[focus].lines[0])
        : "…";
}
function signed(l) {
  return mine(focus)
    ? l.score
    : l.score.includes("M")
      ? l.score.startsWith("−")
        ? l.score.slice(1)
        : "−" + l.score
      : (-l.v / 100).toFixed(2);
}
$("chart").onclick = (e) => {
  let r = $("chart").getBoundingClientRect();
  choose(
    Math.max(
      0,
      Math.min(
        hist.length - 1,
        Math.round(
          ((((e.clientX - r.left) / r.width) * 300 - 5) / 290) *
            (hist.length - 1),
        ),
      ),
    ),
  );
};
function reason(m) {
  let hit = targets(m),
    c = new Chess(m.after),
    other = m.color === "w" ? "b" : "w";
  if (c.isCheckmate())
    return "Şahın kaçabileceği kare ve geçerli savunma kalmıyor. Mat.";
  if (c.isStalemate())
    return "Sırası gelen tarafın yasal hamlesi yok. Konum pat.";
  if (m.isKingsideCastle() || m.isQueensideCastle())
    return "Rokla şah merkezden uzaklaşıyor ve kale oyuna giriyor.";
  if (m.promotion) return "Piyon " + m.to + " karesinde terfi ediyor.";
  if (m.piece !== "k" && !c.inCheck()) {
    let temp = new Chess(m.after);
    temp.remove(m.to);
    let king = c
      .board()
      .flat()
      .find((p) => p && p.type === "k" && p.color === m.color);
    if (king && temp.isAttacked(king.square, other)) {
      let attacker = temp.attackers(king.square, other)[0];
      return (
        m.to +
        " karesindeki " +
        names[m.piece] +
        " açmazda. " +
        attacker +
        " karesindeki " +
        names[temp.get(attacker).type] +
        " şahı hedeflediği için bu taş saldırı hattından ayrılamaz."
      );
    }
  }
  if (hit) return hit;
  if (c.inCheck())
    return (
      "Şah çekildiği için cevaplar sınırlı. " +
      c.moves().slice(0, 4).join(", ") +
      " ile karşılık verilebilir."
    );
  if (m.captured)
    return (
      m.to +
      " karesinde " +
      names[m.captured] +
      " alınıyor." +
      (c.moves({ verbose: true }).some((z) => z.to === m.to)
        ? " Rakip aynı kareye geri alabilir."
        : " Rakip bu taşı hemen geri alamıyor.")
    );
  let before = new Chess(m.before);
  if (before.isAttacked(m.from, other) && !c.isAttacked(m.to, other))
    return m.from + " karesindeki " + names[m.piece] + " saldırıdan çıkıyor.";
  let centers = ["d4", "d5", "e4", "e5"].filter((s) =>
    c.attackers(s, m.color).includes(m.to),
  );
  if (centers.length)
    return (
      m.to +
      " karesindeki " +
      names[m.piece] +
      " merkezde " +
      centers.join(" ve ") +
      " üzerinde baskı kuruyor."
    );
  if ("bn".includes(m.piece) && m.from[1] === (m.color === "w" ? "1" : "8"))
    return "Başlangıç sırasındaki " + names[m.piece] + " gelişiyor.";
  let defend = c
    .board()
    .flat()
    .filter(
      (p) =>
        p &&
        p.color === m.color &&
        p.type !== "k" &&
        c.attackers(p.square, m.color).includes(m.to) &&
        c.isAttacked(p.square, other),
    );
  if (defend.length)
    return (
      m.to +
      " karesindeki " +
      names[m.piece] +
      ", saldırı altındaki " +
      defend[0].square +
      " karesini savunuyor."
    );
  if (["e4", "e5", "d4", "d5"].includes(m.to))
    return "Merkezde " + m.to + " karesi tutuluyor.";
  let squares = c
    .board()
    .flat()
    .map((_, i) => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)))
    .filter(
      (s) =>
        c.attackers(s, m.color).includes(m.to) &&
        !before.attackers(s, m.color).includes(m.from),
    );
  return squares.length
    ? "Bu " +
        names[m.piece] +
        " artık " +
        squares.slice(0, 4).join(", ") +
        " karelerini de kontrol ediyor."
    : "Devam yolunda rakibin zorlayıcı cevaplarını kontrol et.";
}
let waiting = false,
  returnPly = 0;
function actualGame() {
  return mode === -1 && !manual;
}
function clean() {
  pause();
  trial?.terminate();
  trial = null;
  $("custom").replaceChildren();
  pick = null;
  manual = false;
}
function realAt(n) {
  clean();
  mode = -1;
  path = hist;
  jump(n);
}
function choose(i) {
  realAt(i + 1);
}
function route(j) {
  if (j < 0) return realAt(returnPly);
  if (actualGame()) returnPly = index;
  clean();
  mode = j;
  path = results[focus].lines[j].moves;
  index = 0;
  render();
  draw();
}
function pause() {
  clearTimeout(playing);
  playing = null;
  waiting = false;
  $("play").textContent = actualGame() ? "▶︎ Oynat" : "▶︎ Varyant";
}
function tick() {
  if (index >= path.length) return pause();
  if (actualGame() && worker && !results[index]) {
    waiting = true;
    $("play").textContent = "Ⅱ Hesaplıyor";
    playing = setTimeout(tick, 150);
    return;
  }
  waiting = false;
  $("play").textContent = "Ⅱ Duraklat";
  jump(index + 1, true);
  if (playing) playing = setTimeout(tick, +$("speed").value);
}
function play() {
  if (playing) return pause();
  if (index === path.length) jump(0);
  if (actualGame() && !worker && done < hist.length) scan();
  playing = -1;
  tick();
}
function jump(i, auto = false) {
  seen = true;
  if (!auto) pause();
  pick = null;
  $("review").scrollTop = 0;
  let last = index;
  index = Math.max(0, Math.min(i, path.length));
  if (actualGame()) {
    returnPly = index;
    focus = Math.max(0, index - 1);
    rail(true);
    render();
  }
  draw();
  if (
    index === last + 1 &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    let m = path[index - 1],
      src = $("board").querySelector('[data-s="' + m.from + '"]'),
      dest = $("board").querySelector('[data-s="' + m.to + '"]');
    dest.style.zIndex = 1;
    dest
      .querySelector("svg")
      ?.animate(
        [
          {
            transform:
              "translate(" +
              (src.offsetLeft - dest.offsetLeft) +
              "px," +
              (src.offsetTop - dest.offsetTop) +
              "px)",
          },
          { transform: "translate(0,0)" },
        ],
        { duration: 205, easing: "ease-out" },
      );
  }
  if (
    index === path.length ||
    (auto &&
      actualGame() &&
      $("halt").checked &&
      mine(focus) &&
      results[focus]?.loss >= 50)
  )
    pause();
}
$("play").onclick = play;
$("restart").onclick = () => {
  realAt(0);
  play();
};
$("return").onclick = () => realAt(returnPly);
$("seek").oninput = (e) => jump(+e.target.value);
$("prev").onclick = () => jump(index - 1);
$("next").onclick = () => jump(index + 1);
$("start").onclick = () => jump(0);
$("end").onclick = () => jump(path.length);
$("undo").onclick = () => realAt(returnPly);
$("palette").onchange = () => {
  document.body.dataset.palette = $("palette").value;
  try {
    localStorage.setItem("hamleTheme", $("palette").value);
  } catch {}
};
try {
  $("palette").value = localStorage.getItem("hamleTheme") || "forest";
  $("palette").onchange();
} catch {}
function advice(r, m, me) {
  let [a, b] = r.lines,
    reply = a.moves[1],
    played = hist[focus + 1],
    best = r.best ? a : b;
  let s = "";
  if (r.best)
    s = "<strong>" + m.san + "</strong> motorun ilk tercihi. " + reason(m);
  else if (b) {
    let alt = b.moves[0],
      word =
        r.loss < 15
          ? "Yakın bir alternatif"
          : me
            ? "Bunun yerine oynayabilirdin"
            : "Rakibin daha güçlü seçeneği";
    s =
      me && r.loss >= 15
        ? "<strong>" + label(alt) + "</strong> oynayabilirdin. "
        : word + " <strong>" + label(alt) + "</strong>. ";
    if (a.v < -90000 && b.v >= -90000)
      s += "Oynanan hamle zorunlu mata izin veriyor. ";
    else if (b.v > 90000 && a.v <= 90000) s += "Bu yolda zorunlu mat var. ";
    let detail = me ? compare(a, b) : "";
    s += detail || reason(alt);
    if (reply && r.loss >= 50)
      s += " " + m.san + " sonrası en güçlü cevap <b>" + label(reply) + "</b>.";
    if (
      r.loss > 0 &&
      r.loss < 90000 &&
      Math.abs(a.v) < 90000 &&
      Math.abs(b.v) < 90000
    )
      s += " Değer kaybı " + (r.loss / 100).toFixed(2) + " piyon.";
  }
  if (reply && played && played.lan !== reply.lan)
    s +=
      " Oyunda " +
      played.san +
      " geldi" +
      (r.loss >= 50 ? "." : ", motor " + reply.san + " bekliyordu.");
  return s || reason(m);
}
function render() {
  let r = results[focus],
    m = hist[focus],
    box = $("review"),
    me = mine(focus),
    a = r?.lines[0],
    b = r?.lines[1],
    reply = a?.moves[1],
    actual = hist[focus + 1],
    g = grade(r);
  if (actualGame() && !index) {
    box.innerHTML =
      '<span class=eyebrow>MAÇ TEKRARI</span><h2 style="margin:12px 0">Başlangıç konumu</h2><p>Maçı oynatırken her iki tarafın hamlelerini, Stockfish değerlendirmesini ve alternatifleri burada göreceksin.</p><p class=coach>Sarı kareler son hamleyi gösterir. Öneriyi tahtada görmek için ilgili hamleyi seç.</p>';
    button(box, "▶︎ Maçı başlat", play, "darkbtn");
    let moments = results
      .filter((r) => mine(r.i) && r.loss >= 50)
      .sort((a, b) => moveAccuracy(a) - moveAccuracy(b));
    if (moments.length) {
      box.insertAdjacentHTML(
        "beforeend",
        "<p class=eyebrow>Kritik kararların</p>",
      );
      for (let r of moments.slice(0, 4))
        button(
          box,
          label(hist[r.i]) +
            "  ·  " +
            lessons[topic(r)][0] +
            "  " +
            pct(moveAccuracy(r)),
          () => choose(r.i),
          "route",
        );
    }
    return;
  }
  let why = r
    ? advice(r, m, me)
    : reason(m) + " Motor değerlendirmesi bekleniyor.";
  box.innerHTML =
    "<div class=between><span class=eyebrow>" +
    (me ? "SENİN HAMLEN" : "RAKİBİN HAMLESİ") +
    '</span><div class=row><button id=back>‹</button><button id=ahead>›</button></div></div><div class=between style="margin-top:10px"><h2>' +
    label(m) +
    '</h2><span class=badge style="--tone:' +
    tones[g] +
    '">' +
    (r ? grades[g] + " · " + pct(moveAccuracy(r)) : "Sırada") +
    "</span></div><p class=coach>" +
    why +
    "</p><div class=between><span class=eyebrow>DEVAM YOLLARI</span><small>Senin açından</small></div>";
  if (r && r.lines[1]) {
    let l = r.lines[1],
      tip = document.createElement("div");
    tip.className = "bestMove";
    tip.innerHTML =
      "<div class=between><b>" +
      (r.best ? "Alternatif" : r.loss < 15 ? "Yakın tercih" : "Motor önerisi") +
      " · " +
      l.moves[0].san +
      "</b></div><p>" +
      l.moves
        .slice(0, 5)
        .map((m, i) => label(m, !i || m.color === "w"))
        .join("　") +
      "</p>";
    button(tip.firstChild, "Tahtada göster", () => {
      route(1);
      jump(1);
    });
    box.querySelector(".coach").after(tip);
  }
  let ids = hist
    .map((_, i) => i)
    .filter(
      (i) =>
        $("filter").value === "all" ||
        (mine(i) && ($("filter").value === "mine" || results[i]?.loss >= 50)),
    );
  for (let [id, list] of [
    ["back", ids.filter((i) => i < focus).reverse()],
    ["ahead", ids.filter((i) => i > focus)],
  ]) {
    $(id).disabled = !list.length;
    $(id).onclick = () => choose(list[0]);
  }
  if (r && actualGame()) {
    coachPanel(box, r);
    matchNotes();
  }
  if (me && r && r.loss >= 50)
    button(
      box,
      "Çalış · " + lessons[topic(r)][0],
      () => practice([item(r)]),
      "studyNow",
    );
  r?.lines.forEach((l, j) => {
    let t = button(
      box,
      "",
      () => {
        route(j);
        jump(1);
      },
      "route " + (mode === j ? "active" : ""),
    );
    t.innerHTML =
      dot(j === 0 && !r.best ? "#f48356" : j === 2 ? "#8c9aea" : "#5acd99") +
      "<b>" +
      l.moves[0].san +
      "</b><small>" +
      (j === 0
        ? r.best
          ? "Oynanan · En iyi"
          : "Oynanan"
        : j === 1 && !r.best
          ? "Motor önerisi"
          : styleOf(l)) +
      "</small>" +
      signed(l);
  });
  if (!actualGame()) {
    let br = document.createElement("div");
    br.className = "branch";
    box.append(br);
    br.innerHTML =
      "<span class=eyebrow>" +
      (manual ? "SENİN DENEMEN" : "MOTOR VARYANTI") +
      "</span><div id=steps></div><p id=hint></p>";
    button($("steps"), "↤", () => jump(0));
    path.forEach((m, i) =>
      button($("steps"), label(m, !i || m.color === "w"), () => jump(i + 1)),
    );
    box.querySelector(".coach").after(br);
    button(box, "Maça geri dön", () => realAt(returnPly));
  }
  predict();
}
$("filter").onchange = () => {
  rail();
  render();
  draw();
};
function arrow(m, color) {
  let pt = (s) => {
      let x = s.charCodeAt(0) - 96.5,
        y = 8.5 - s[1];
      return rev ? [8 - x, 8 - y] : [x, y];
    },
    [x, y] = pt(m.from),
    [u, v] = pt(m.to);
  return (
    '<g transform="translate(' +
    x +
    " " +
    y +
    ") rotate(" +
    (Math.atan2(v - y, u - x) * 180) / Math.PI +
    ')" fill="' +
    color +
    '" opacity=".86"><path d="M0 -.077 H' +
    (Math.hypot(v - y, u - x) - 0.42) +
    ' v-.15 l.42 .227 -.42 .227 v-.15 H0Z"/></g>'
  );
}
function draw() {
  let m = path[index - 1],
    c = new Chess(m ? m.after : path[0].before),
    board = $("board");
  board.replaceChildren();
  let sq = (i) => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8));
  for (let i = 0; i < 64; i++) {
    let s = sq(rev ? 63 - i : i),
      p = c.get(s),
      d = document.createElement("div");
    d.className =
      "sq " +
      (((i % 8) + Math.floor(i / 8)) % 2 ? "dark " : "") +
      ([m?.from, m?.to].includes(s) ? "lit" : "");
    d.innerHTML =
      (p
        ? '<svg viewBox="0 0 45 45">' +
          pieces[p.color + p.type.toUpperCase()] +
          "</svg>"
        : "") +
      (i % 8 === 0 ? "<b>" + s[1] + "</b>" : "") +
      (i >= 56 ? "<i>" + s[0] + "</i>" : "");
    d.dataset.s = s;
    d.onclick = () => touch(s, c);
    board.append(d);
  }
  let h = games[+$("games").value].h;
  for (let id of ["top", "bottom"]) {
    let w = (id === "bottom") !== rev,
      el = $(id);
    el.innerHTML = '<span class="pawn ' + (w ? "" : "black") + '"></span>';
    let nick = document.createElement("span");
    nick.className = "nick";
    nick.textContent = h[w ? "White" : "Black"] || "?";
    el.append(nick);
    let info = document.createElement("small");
    info.textContent =
      (w ? "Beyaz" : "Siyah") +
      (actualGame() && index === hist.length
        ? ""
        : (w ? "w" : "b") === c.turn()
          ? " • Hamlede"
          : "");
    let stamp = clockAt(w ? "w" : "b");
    if (stamp)
      info.textContent =
        stamp + " · " + info.textContent.replace(" • Hamlede", "");
    el.append(info);
    let mark = document.createElement("button");
    mark.className = "accMark";
    mark.id = "accuracy-" + (w ? "w" : "b");
    mark.onclick = () => {
      pause();
      $("method").showModal();
    };
    el.append(mark);
  }
  reportAccuracy();
  let r = results[focus],
    a = path[index],
    art = "";
  if (pick) {
    let valid = c.moves({ square: pick, verbose: true }).map((z) => z.to);
    for (let sq of board.children) {
      if (sq.dataset.s === pick) sq.classList.add("pick");
      if (valid.includes(sq.dataset.s)) sq.classList.add("dest");
    }
  } else if (a && !actualGame()) {
    art = arrow(
      a,
      manual
        ? "#385fc2"
        : mode < 0
          ? "#946503"
          : mode === 2
            ? "#5055bb"
            : mode === 0 && !r?.best && !index
              ? "#d85021"
              : "#007858",
    );
    if (!index && mode === 0 && !manual && r && !r.best && r.lines[1])
      art += arrow(r.lines[1].moves[0], "#007858");
  }
  board.insertAdjacentHTML(
    "beforeend",
    '<svg class=arrows viewBox="0 0 8 8">' + art + "</svg>",
  );
  $("prev").disabled = $("start").disabled = !index;
  $("next").disabled = $("end").disabled = !a;
  $("position").textContent =
    (m ? label(m) : "Başlangıç") + " · " + index + " / " + path.length;
  $("return").hidden = actualGame();
  $("seek").max = path.length;
  $("seek").value = index;
  $("gameTag").textContent = actualGame()
    ? index === hist.length
      ? "SONUÇ " + h.Result
      : "MAÇ"
    : manual
      ? "DENEME"
      : "VARYANT";
  if (!playing)
    $("play").textContent = actualGame() ? "▶︎ Oynat" : "▶︎ Varyant";
  $("inlineNote").textContent =
    actualGame() && index
      ? r
        ? grades[grade(r)] +
          (r.lines[1]
            ? " · " +
              (r.best ? "Alternatif " : "Öneri ") +
              r.lines[1].moves[0].san
            : "")
        : "Hesaplanıyor…"
      : "";
  if ($("steps")) {
    let steps = $("steps");
    steps.querySelector(".active")?.classList.remove("active");
    let current = steps.children[index];
    current?.classList.add("active");
    if (current)
      steps.scrollTop = current.offsetTop - steps.firstChild.offsetTop - 45;
    $("hint").textContent = m ? reason(m) : reason(path[0]);
  }
  if (manual && index !== path.length) $("custom").hidden = true;
  else $("custom").hidden = false;
}
async function touch(s, c) {
  pause();
  seen = true;
  if (c.get(s)?.color === c.turn()) {
    pick = pick === s ? null : s;
    draw();
    return;
  }
  if (!pick) return;
  let choices = c
      .moves({ square: pick, verbose: true })
      .filter((m) => m.to === s),
    move = choices[0];
  if (choices.length > 1) {
    let p =
      arguments[2] ||
      prompt("Terfi seçimi (q vezir, r kale, b fil, n at)", "q");
    move = choices.find((x) => x.promotion === p);
  }
  pick = null;
  if (!move) {
    draw();
    return;
  }
  trial?.terminate();
  manual = true;
  path = path.slice(0, index).concat(move);
  index++;
  render();
  draw();
  let box = $("custom");
  box.textContent = "Denemen hesaplanıyor…";
  c.move(move.lan);
  if (c.isGameOver()) {
    box.textContent = c.isCheckmate() ? "Mat" : "Beraberlik";
    return;
  }
  let w = (trial = new Worker(engine));
  try {
    await ask(w, "uci", "uciok");
    await ask(w, "isready", "readyok");
    w.postMessage("position fen " + c.fen());
    let [l] = await ask(w, "go depth 12", "bestmove");
    if (w !== trial) return;
    let ms = l.pv.map((u) => c.move(u));
    box.textContent =
      "En iyi cevap · " +
      ms
        .slice(0, 6)
        .map((m, i) => label(m, !i || m.color === "w"))
        .join(" ") +
      " ";
    button(
      box,
      "Yolu ekle",
      () => {
        path.push(...ms);
        box.replaceChildren();
        render();
        draw();
      },
      "mini",
    );
  } catch {
    box.textContent = "Bu deneme değerlendirilemedi.";
  } finally {
    w.terminate();
  }
}
let maiaWorker,
  serial = 0,
  elo = "auto",
  saved = [],
  permanent = true;
const db = "hamle.akademi.r1";
try {
  saved = JSON.parse(localStorage.getItem(db) || "[]");
} catch {
  permanent = false;
}
const current = () => games[+$("games").value];
function predict() {
  let box = $("review"),
    block = document.createElement("div");
  block.id = "maia";
  block.innerHTML =
    '<div class=between><h3>Maia 3</h3><select id=level aria-label="Maia seviyesi"><option value=auto>Otomatik</option>' +
    [900, 1100, 1300, 1500, 1700, 1900, 2100, 2300]
      .map((x) => "<option>" + x + "</option>")
      .join("") +
    '</select></div><small id=maiaInfo></small><div id=prediction></div><p id=mCoach style="font-size:14px;margin:10px 0"></p><small>Yüzdeler modelin hamle tahminidir. Bir hamleye dokunarak tahtada dene.</small>';
  box.append(block);
  $("level").value = elo;
  $("level").onchange = (e) => {
    elo = e.target.value;
    request();
  };
  function request() {
    let h = current().h,
      m = hist[focus],
      rating = Number(h[m.color === "w" ? "WhiteElo" : "BlackElo"]),
      n = elo === "auto" ? rating || 1500 : +elo;
    $("maiaInfo").textContent =
      n +
      " Elo " +
      (elo === "auto" && !rating ? "(varsayılan) " : "") +
      "· " +
      (mine(focus) ? "Senin sıran" : "Rakibin sırası");
    let out = $("prediction");
    $("mCoach").textContent = "";
    out.textContent = "Hesaplanıyor…";
    if (!maiaWorker) {
      maiaWorker = new Worker(
        URL.createObjectURL(
          new Blob([$("maiaJS").textContent], { type: "text/javascript" }),
        ),
      );
      maiaWorker.onerror = () => {
        $("prediction").textContent = "Maia açılamadı.";
      };
    }
    let id = ++serial;
    maiaWorker.onmessage = ({ data }) => {
      if (id !== data.id || !out.isConnected) return;
      out.replaceChildren();
      if (data.error) {
        out.textContent = "Maia yüklenemedi.";
        return;
      }
      let r = results[focus];
      if (r && data.moves.length) {
        let human = new Chess(m.before).move(data.moves[0][0]),
          best = r.lines[r.best ? 0 : 1]?.moves[0],
          known = r.lines.find((l) => l.moves[0].lan === human.lan);
        if (best) {
          let note =
            human.lan === best.lan
              ? "Maia ve Stockfish " +
                best.san +
                " üzerinde birleşiyor. " +
                reason(best)
              : "Maia en çok " +
                human.san +
                " bekliyor. Stockfish ise " +
                best.san +
                " öneriyor. " +
                reason(best);
          if (human.lan !== best.lan && known?.moves[1])
            note +=
              " " +
              human.san +
              " oynanırsa " +
              known.moves[1].san +
              " cevabını hesapla.";
          $("mCoach").textContent = note;
        }
      }
      for (let [u, p] of data.moves.slice(0, 3)) {
        let z = new Chess(m.before).move(u);
        button(out, z.san + " %" + (p * 100).toFixed(1), () => {
          let j =
            results[focus]?.lines.findIndex((l) => l.moves[0].lan === u) ?? -1;
          if (j >= 0) {
            route(j);
            jump(1);
          } else {
            clean();
            mode = 0;
            path = [];
            index = 0;
            pick = z.from;
            touch(z.to, new Chess(m.before), z.promotion);
          }
        });
      }
    };
    maiaWorker.postMessage({
      id,
      fen: m.before,
      priorFens: hist.slice(Math.max(0, focus - 7), focus).map((x) => x.before),
      selfElo: n,
      oppoElo: Number(h[m.color === "w" ? "BlackElo" : "WhiteElo"]) || n,
    });
  }
  request();
}
function styleOf(l) {
  let m = l.moves[0],
    c = new Chess(m.after),
    before = new Chess(m.before),
    opp = c.turn();
  if (m.san.includes("#")) return "Mat";
  if (m.isKingsideCastle() || m.isQueensideCastle()) return "Rok";
  if (m.san.includes("+")) return "Şahlı saldırı";
  if (targets(m)) return "Saldırı";
  if (m.captured) return "Taş alma";
  if (
    before.inCheck() ||
    (before.isAttacked(m.from, opp) && !c.isAttacked(m.to, opp))
  )
    return "Savunma";
  if ("bn".includes(m.piece) && m.from[1] === (m.color === "w" ? "1" : "8"))
    return "Gelişim";
  if (
    ["d4", "e4", "d5", "e5"].some(
      (s) => m.to === s || c.attackers(s, m.color).includes(m.to),
    )
  )
    return "Merkez";
  return "Konumsal";
}
const lessons = {
  mate: [
    "Mat tehditlerini savun",
    "Önce rakibin tüm şah çekişlerini bul. Her biri için kaçış karesini, araya girecek taşı ve saldıranı alma olanağını kontrol et.",
    "defensiveMove",
  ],
  finish: [
    "Matı tamamlama",
    "Şah çekişlerini sırala. Her adayda rakip şahın gidebileceği kareleri tek tek eleyip zorunlu matı hesapla.",
    "mate",
  ],
  pin: [
    "Açmazdaki taşlar",
    "Şahından çıkan hatları tara. Savunma yapacağını düşündüğün taş hareket ettiğinde şah açıkta kalıyor mu?",
    "pin",
  ],
  fork: [
    "Çifte saldırı",
    "Rakibin atının ve vezirinin bir hamlede iki değerli hedefe saldırabileceği kareleri bul. Bir hedefi çekmeyi veya o kareyi savunmayı dene.",
    "fork",
  ],
  loose: [
    "Savunmasız taşlar",
    "Hamleden sonra rakibin alabileceği taşları say. Her alışa yasal bir geri alışın olup olmadığını tahtada doğrula.",
    "hangingPiece",
  ],
  trade: [
    "Değişim hesabı",
    "Alışları sonuna kadar hesapla. İki tarafın kaybettiği materyali ayrı say ve araya giren şah çekişlerine bak.",
    "capturingDefender",
  ],
  checks: [
    "Şah çekerek tempo kazanma",
    "Hamleni yapmadan önce rakibin şah çekişlerini sırala. Hangi cevapların seni asıl planından uzaklaştırdığını bul.",
    "defensiveMove",
  ],
  early: [
    "Açılışta aday seçimi",
    "İki aday bul. Her birinde merkez kontrolünü, gelişmeyen hafif taşlarını ve rok imkânını karşılaştır.",
    "opening",
  ],
  ending: [
    "Oyun sonu hesabı",
    "Şahları ve geçer piyonları işaretle. Önce zorunlu hamleleri, sonra şahın aktifleşeceği yolu hesapla.",
    "endgame",
  ],
  calc: [
    "Varyant hesabı",
    "İki aday seç. Her biri için rakibin en güçlü cevabını ve kendi karşılığını bul. Son konumları materyal ve şah güvenliğiyle kıyasla.",
    "middlegame",
  ],
};
function topic(r) {
  let [a, b] = r.lines,
    m = a.moves[0],
    z = a.moves[1];
  if (a.v < -90000 && b?.v >= -90000) return "mate";
  if (b?.v > 90000 && a.v <= 90000) return "finish";
  if (reason(m).includes("açmazda")) return "pin";
  if (z && targets(z).includes("aynı anda")) return "fork";
  if (
    z?.captured &&
    !z.isEnPassant() &&
    !new Chess(z.before).isAttacked(z.to, m.color)
  )
    return "loose";
  if (z?.san.includes("+")) return "checks";
  if (z?.captured) return "trade";
  let piecesLeft = new Chess(m.before)
    .board()
    .flat()
    .filter((x) => x && x.type !== "p").length;
  return piecesLeft <= 6
    ? "ending"
    : +m.before.split(" ")[5] <= 10
      ? "early"
      : "calc";
}
function item(r) {
  let [a, b] = r.lines,
    m = a.moves[0],
    best = r.best ? a : b;
  return {
    t: topic(r),
    i: r.i,
    label: label(m),
    fen: m.before,
    loss: r.loss,
    answer: best.moves[0].lan,
    line: best.moves
      .slice(0, 6)
      .map((x) => label(x))
      .join(" "),
    reply: a.moves[1]?.san,
    depth: r.d,
    played: m.san,
    why: (!r.best && compare(a, b)) || reason(best.moves[0]),
  };
}
function snapshot() {
  let { h, demo } = current(),
    color = $("side").value,
    ids = results.filter((r) => mine(r.i)),
    key = [
      h.White,
      h.Black,
      h.UTCDate || h.Date,
      h.UTCTime,
      h.Site,
      color,
      hist[0].before,
      hist.map((x) => x.lan).join(" "),
    ].join("|");
  return {
    key,
    demo,
    n: ids.length,
    total: hist.filter((m, i) => mine(i)).length,
    owner: (h[color === "w" ? "White" : "Black"] || "?").toLowerCase(),
    name: (h.White || "?") + " – " + (h.Black || "?"),
    items: ids.filter((r) => r.loss >= 50 && !r.best).map(item),
    extra: ids
      .filter((r) => r.loss < 50 || r.best)
      .sort((a, b) => b.loss - a.loss)
      .slice(0, 3)
      .map(item),
  };
}
function persist() {
  try {
    localStorage.setItem(db, JSON.stringify(saved));
  } catch {
    permanent = false;
  }
}
function record() {
  let s = snapshot();
  if (!s.demo && s.n) {
    saved = [s, ...saved.filter((x) => x.key !== s.key)].slice(0, 30);
    persist();
  }
  banner(s);
}
function groups(items) {
  let map = {};
  for (let x of items) (map[x.t] ??= []).push(x);
  return Object.values(map).sort(
    (a, b) =>
      b.length - a.length ||
      Math.max(...b.map((x) => x.loss)) - Math.max(...a.map((x) => x.loss)),
  );
}
function banner(s) {
  let lead = s && groups(s.items)[0];
  $("headline").textContent = lead
    ? lessons[lead[0].t][0]
    : s
      ? "Aday hamlelerini karşılaştır"
      : "Çalışma planın hazırlanıyor";
  $("subline").textContent =
    (current().demo ? "Örnek oyun · " : "") +
    (s
      ? s.n + " hamlende " + s.items.length + " çalışma konumu"
      : "Önce senin hamlelerin taranıyor.");
}
function report() {
  let s = snapshot(),
    box = $("report"),
    past =
      s.demo || s.owner === "?"
        ? []
        : saved.filter((x) => x.key !== s.key && x.owner === s.owner),
    all = [s, ...past],
    list = all.flatMap((g, k) =>
      g.items.map((x) => ({ ...x, k, name: g.name })),
    ),
    sets = groups(list);
  box.innerHTML =
    "<small>" +
    (s.demo
      ? "ÖRNEK OYUN · GEÇMİŞE EKLENMEZ"
      : "SEÇİLİ OYUN + " + past.length + " ÖNCEKİ OYUN") +
    "</small><p>Bu oyunda " +
    s.n +
    " / " +
    s.total +
    " hamlen incelendi. " +
    (s.n < s.total ? "Analiz sürerken sonuçlar değişebilir. " : "") +
    "Toplam " +
    all.reduce((v, g) => v + g.n, 0) +
    " hamlede " +
    list.length +
    " kritik konum var.</p>";
  if (!permanent)
    box.append(
      "Tarayıcı kalıcı kayıt izni vermedi. Geçmiş bu oturumla sınırlı.",
    );
  if (!sets.length) {
    box.append(
      "Şu ana kadar belirgin bir zayıflık bulunmadı. İki aday hamle seçip rakibin en iyi cevabını hesapla. ",
    );
    if (s.extra.length)
      button(box, "Konumları dene", () => practice(s.extra), "darkbtn");
    return;
  }
  box.insertAdjacentHTML(
    "beforeend",
    "<b>20 dakikalık antrenman</b><p>5 dk ilk konumu tahtada hesapla. 10 dk çözüme bakmadan tekrar dene. 5 dk motorun yoluyla kendi hesabını karşılaştır.</p><small>En sık görülen konu önce gelir. Eşitlikte en büyük kayıp belirleyicidir. Etiketler motor varyantındaki işaretlere dayalı tahminlerdir.</small>",
  );
  for (let [i, set] of sets.entries()) {
    set.sort((a, b) => b.loss - a.loss);
    let [name, tip, link] = lessons[set[0].t],
      el = document.createElement("div");
    el.className = "lesson";
    box.append(el);
    el.innerHTML =
      "<h3>" +
      (i + 1) +
      ". " +
      name +
      "</h3><small>" +
      set.length +
      " konum · " +
      new Set(set.map((x) => x.k)).size +
      " oyun</small><p>" +
      tip +
      "</p>";
    button(el, "Tahtada çöz", () => practice(set), "darkbtn");
    for (let x of set.filter((x) => !x.k))
      button(el, x.label, () => {
        $("plan").close();
        $("filter").value = "all";
        choose(x.i);
        $("board").scrollIntoView({ block: "center" });
      });
    el.insertAdjacentHTML(
      "beforeend",
      '<p><a target=_blank rel=noopener href="https://lichess.org/training/' +
        link +
        '">Lichess’te ek alıştırma ↗︎</a></p>',
    );
  }
}
$("study").onclick = () => {
  pause();
  report();
  $("plan").showModal();
};
$("clear").onclick = () => {
  if (confirm("Bu bilgisayardaki analiz geçmişi silinsin mi?")) {
    saved = [];
    persist();
    report();
  }
};
function practice(list) {
  pause();
  $("again").disabled = $("reveal").disabled = false;
  let k = 0,
    first = 0,
    tries = 0,
    solved = false;
  if (!$("drill").open) $("drill").showModal();
  function load() {
    let x = list[k],
      c = new Chess(x.fen),
      rev = c.turn() === "b",
      picked = null;
    $("question").textContent =
      (rev ? "Siyah" : "Beyaz") + " oynar. En güçlü hamleyi bul.";
    $("counter").textContent =
      k +
      1 +
      " / " +
      list.length +
      " · " +
      (x.name || current().h.White + " – " + current().h.Black);
    $("feedback").textContent = "Bir taş seç ve hedef kareye dokun.";
    $("another").textContent = k === list.length - 1 ? "Bitir" : "Sonraki";
    function paint() {
      let board = $("practiceBoard");
      board.replaceChildren();
      let sq = (i) => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)),
        valid = picked
          ? c.moves({ square: picked, verbose: true }).map((m) => m.to)
          : [];
      for (let i = 0; i < 64; i++) {
        let s = sq(rev ? 63 - i : i),
          p = c.get(s),
          d = document.createElement("div");
        d.className =
          "sq " +
          (((i % 8) + Math.floor(i / 8)) % 2 ? "dark " : "") +
          (s === picked ? "pick" : valid.includes(s) ? "dest" : "");
        d.innerHTML =
          (p
            ? '<svg viewBox="0 0 45 45">' +
              pieces[p.color + p.type.toUpperCase()] +
              "</svg>"
            : "") +
          (i % 8 === 0 ? "<b>" + s[1] + "</b>" : "") +
          (i >= 56 ? "<i>" + s[0] + "</i>" : "");
        d.dataset.s = s;
        d.onclick = () => select(s);
        board.append(d);
      }
    }
    function select(s) {
      if (c.get(s)?.color === c.turn()) {
        picked = s;
        paint();
        return;
      }
      if (!picked) return;
      let moves = c
          .moves({ square: picked, verbose: true })
          .filter((m) => m.to === s),
        m = moves[0];
      if (moves.length > 1) {
        let p = prompt("Terfi (q, r, b, n)", "q");
        m = moves.find((z) => z.promotion === p);
      }
      picked = null;
      paint();
      if (!m) return;
      if (m.lan === x.answer) {
        if (!tries && !solved) first++;
        solved = true;
        solution("Buldun! ");
      } else {
        tries++;
        $("feedback").textContent =
          m.san +
          " motorun ilk tercihi değil. " +
          (m.san === x.played && x.reply
            ? "Rakibin " + x.reply + " cevabını hesapla. "
            : "") +
          "Başka bir aday dene.";
      }
    }
    function solution(prefix) {
      remember(x, !!prefix && !tries);
      solved = true;
      $("feedback").textContent =
        prefix + "D" + x.depth + " · " + x.line + ". " + x.why;
      let m = c.move(x.answer);
      paint();
      for (let s of [m.from, m.to])
        $("practiceBoard")
          .querySelector('[data-s="' + s + '"]')
          .classList.add("lit");
      for (let d of $("practiceBoard").children) d.onclick = null;
    }
    $("reveal").onclick = () => {
      if (c.fen() === x.fen) solution("");
    };
    $("again").onclick = () => {
      tries++;
      load();
    };
    $("another").onclick = () => {
      if (++k === list.length) {
        $("feedback").textContent =
          "İlk denemede doğru · " +
          first +
          " / " +
          list.length +
          ". " +
          (first === list.length
            ? "Bir sonraki çalışmada rakibin cevabını da hesapla."
            : "Önce rakibin tehditlerini sayıp kaçırdığın konumlara dön.");
        $("another").textContent = "Kapat";
        $("another").onclick = () => $("drill").close();
        $("again").disabled = $("reveal").disabled = true;
        for (let d of $("practiceBoard").children) d.onclick = null;
      } else {
        tries = 0;
        solved = false;
        load();
      }
    };
    paint();
  }
  load();
}
function compactArchive(parts) {
  const tags = /^\[(\w+) "([^"\n]*)"\]/gm;
  const list = [];
  for (let part of parts) {
    let headers = Object.fromEntries(
      Array.from(part.matchAll(tags), (m) => [m[1], m[2]]),
    );
    if (
      !headers.GameId ||
      !headers.White ||
      !headers.Black ||
      !["1-0", "0-1", "1/2-1/2"].includes(headers.Result)
    )
      continue;
    let full;
    const get = () => (full ??= decodeGames(part)[0]);
    list.push({
      h: headers,
      demo: false,
      get moves() {
        return get().moves;
      },
      get clocks() {
        return get().clocks;
      },
    });
  }
  return list;
}
function matchNotes() {
  let box = $("review"),
    panel = document.createElement("details");
  panel.className = "coachBox";
  let m = hist[focus],
    id =
      "note." +
      (current().h.GameId || hist[0].before + hist.map((m) => m.lan).join("")) +
      "." +
      focus;
  let note = "";
  try {
    note = localStorage.getItem(id) || "";
  } catch {}
  let text = document.createElement("textarea"),
    label = document.createElement("summary"),
    state = document.createElement("small");
  label.textContent = note ? "Notumu aç" : "Bu hamleye not ekle";
  text.value = note;
  text.placeholder = "Ne hesapladım? Rakibin hangi cevabını kaçırdım?";
  text.onfocus = pause;
  text.oninput = () => {
    try {
      if (text.value) localStorage.setItem(id, text.value);
      else localStorage.removeItem(id);
      state.textContent = "Bu tarayıcıya kaydedildi.";
      label.textContent = text.value ? "Notumu aç" : "Bu hamleye not ekle";
    } catch {
      state.textContent = "Tarayıcıya kaydedilemedi.";
    }
  };
  panel.append(label, text, state);
  box.append(panel);
}
function concrete(l) {
  let moves = l.moves,
    parts = [],
    delta = 0;
  for (let [i, m] of moves.slice(0, 6).entries()) {
    if (m.captured) delta += (i % 2 ? -1 : 1) * val[m.captured];
    if (m.promotion) delta += (i % 2 ? -1 : 1) * (val[m.promotion] - 1);
    if (i > 0 && i <= 3 && m.captured)
      parts.push(
        label(m) +
          " ile " +
          (m.isEnPassant()
            ? "geçerken piyonu"
            : m.to + " karesindeki " + object[m.captured]) +
          " alıyor",
      );
  }
  if (!parts.length) return "";
  return (
    " " +
    parts.join(". ") +
    "." +
    (delta
      ? " Bu dizide ilk " +
        Math.min(moves.length, 6) +
        " yarım hamlenin sonunda oynayan tarafın net materyal değişimi " +
        (delta > 0 ? "+" : "") +
        delta +
        " piyon."
      : "")
  );
}
function turningPoint() {
  let mineAll = results
      .filter((r) => mine(r.i) && r.loss >= 50)
      .sort((a, b) => moveAccuracy(a) - moveAccuracy(b)),
    r = mineAll[0];
  if (!r) return "İncelenen hamlelerin içinde en az yarım piyonluk kayıp yok.";
  return (
    label(hist[r.i]) +
    " en düşük doğruluğa sahip kritik hamlen (" +
    pct(moveAccuracy(r)) +
    "). " +
    advice(r, hist[r.i], true).replace(/<[^>]+>/g, "")
  );
}
function clockAt(color) {
  if (!actualGame() || !current().clocks?.length) return "";
  let k = index - 1;
  if (k >= 0 && hist[k].color !== color) k--;
  let n =
    k >= 0
      ? current().clocks[k]
      : Number(current().h.TimeControl?.split("+")[0]);
  return Number.isFinite(n)
    ? Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0")
    : "";
}

let view = "home",
  archive = [],
  memo = new Map(),
  queue = null,
  storeDB = null,
  sessionOnly = false,
  queueHeld = false,
  quizStats = {};
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const averageOf = (a) =>
  a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const fmt = () => $("format").value;
const subset = () => archive.filter((g) => !fmt() || g.speed === fmt());
const pack = (r) => ({ ...r, lines: r.lines.map(({ moves, ...l }) => l) });
function expand(g, r) {
  return {
    ...r,
    lines: r.lines.map((l) => {
      let c = new Chess(g.moves[r.i].before),
        moves = [];
      for (let u of l.pv)
        try {
          moves.push(c.move(u));
        } catch {
          break;
        }
      return { ...l, moves };
    }),
  };
}
function validRec(g, rec) {
  return (
    rec &&
    rec.length === g.moves.length &&
    rec.every((r, i) => r.i === i && r.lines[0].pv[0] === g.moves[i].lan)
  );
}
function describeGame(g) {
  const h = g.h,
    white = h.White?.toLowerCase() === account,
    us = white ? "White" : "Black",
    them = white ? "Black" : "White";
  g.id = h.GameId || h.Site;
  g.us = white ? "w" : "b";
  g.opp = h[them];
  g.rating = Number(h[us + "Elo"]) || 0;
  g.diff = Number(h[us + "RatingDiff"]) || 0;
  g.oppRating = h[them + "Elo"];
  g.date = h.UTCDate || h.Date;
  g.opening = (h.Opening || "Tanımsız").split(":")[0];
  g.speed =
    (h.Event || "")
      .match(/rapid|blitz|bullet|correspondence|classical/i)?.[0]
      ?.toLowerCase() || "other";
  g.result =
    h.Result === "1/2-1/2"
      ? "B"
      : h.Result === (white ? "1-0" : "0-1")
        ? "G"
        : "M";
  return g;
}
function stage(m) {
  return new Chess(m.before)
    .board()
    .flat()
    .filter((p) => p && p.type !== "p").length <= 6
    ? "Oyun sonu"
    : +m.before.split(" ")[5] <= 10
      ? "Açılış"
      : "Oyun ortası";
}
function derive(g) {
  let data = memo.get(g.id);
  if (!data || g.mark === data) return;
  if (!validRec(g, data)) return;
  g.mark = data;
  g.score = calculate(g.moves, data);
  g.study = [];
  g.phases = [];
  g.timed = [];
  let prior = Number(g.h.TimeControl?.split("+")[0]),
    inc = Number(g.h.TimeControl?.split("+")[1] || 0);
  for (let r of data) {
    let m = g.moves[r.i];
    if (m.color !== g.us) continue;
    let acc = moveAccuracy(r);
    g.phases.push([stage(m), acc]);
    let clock = g.clocks?.[r.i];
    if (clock != null && prior != null && Number.isFinite(prior)) {
      if (r.i > 1) g.timed.push([prior, acc, Math.max(0, prior + inc - clock)]);
      prior = clock;
    }
    if (r.loss >= 50 && !r.best) {
      let x = item(expand(g, r));
      g.study.push({
        ...x,
        id: g.id,
        name: g.opp + " · " + g.date,
        drop: 100 - acc,
      });
    }
  }
}
function cache(g, data, persist = true) {
  if (!g.h.GameId || !validRec(g, data)) return;
  describeGame(g);
  if ((memo.get(g.id)?.[0].d || 0) > data[0].d) return;
  memo.set(g.id, data);
  derive(g);
  let copy = archive.find((x) => x.id === g.id);
  if (copy && copy !== g) derive(copy);
  if (persist && storeDB) {
    try {
      let tx = storeDB.transaction("matches", "readwrite");
      tx.objectStore("matches").put(data, g.id);
      tx.onabort = () => (sessionOnly = true);
    } catch {
      sessionOnly = true;
    }
  }
}
function recover() {
  try {
    quizStats = JSON.parse(localStorage.getItem("hamle.cards") || "{}");
  } catch {}
  let task;
  try {
    task = indexedDB.open("hamleAcademy", 1);
  } catch {
    sessionOnly = true;
    return;
  }
  task.onupgradeneeded = () => task.result.createObjectStore("matches");
  task.onerror = () => (sessionOnly = true);
  task.onsuccess = () => {
    storeDB = task.result;
    let tx = storeDB.transaction("matches"),
      table = tx.objectStore("matches");
    for (let g of archive) {
      let rq = table.get(g.id);
      rq.onsuccess = () => {
        if (rq.result) cache(g, rq.result, false);
      };
    }
    tx.oncomplete = () => {
      dashboard();
      let g = current();
      if (!g || !g.id || !worker) return;
      let data = memo.get(g.id);
      if (data && data[0].d === +$("depth").value && !index && !manual) reset();
    };
  };
}
function register(list) {
  archive = list.map(describeGame);
  for (let g of archive) {
    derive(g);
  }
  if (!subset().length) $("format").value = "";
  dashboard();
}
function navigate(id) {
  pause();
  view = id;
  for (let name of ["home", "vault", "arena", "gym"])
    $(name).hidden = name !== id;
  $("who").hidden = id === "arena";
  $("head").textContent =
    { home: "Bugünün çalışması", vault: "Oyun arşivi", gym: "Antrenman odası" }[
      id
    ] || "";
  document
    .querySelectorAll("#tabs button")
    .forEach((b) => b.classList.toggle("on", b.dataset.to === id));
  if (id !== "arena") dashboard();
  window.scrollTo(0, 0);
}
function visit(g, i) {
  $("user").value = account;
  listGames(archive);
  $("games").value = String(archive.indexOf(g));
  let data = memo.get(g.id);
  $("depth").value = data ? String(data[0].d) : "11";
  selectGame();
  navigate("arena");
  if (i != null) choose(i);
}
function rows(el, games) {
  el.replaceChildren();
  for (let g of games) {
    let b = button(el, "", () => visit(g), "gameRow");
    b.innerHTML =
      '<span><b><span class="pieceDot ' +
      g.us +
      '"></span>' +
      esc(g.opp) +
      "</b><small>" +
      esc(g.date) +
      " · " +
      esc(
        g.h.TimeControl?.replace("600+0", "10+0").replace(/^(\d+)\+/, (_, s) =>
          s == 10 ? "10+" : (+s / 60).toFixed(+s % 60 ? 1 : 0) + "+",
        ),
      ) +
      " dk</small></span><span><b>" +
      esc(g.opening) +
      "</b><small>" +
      esc(g.h.ECO) +
      " · " +
      esc(g.h.Result) +
      '</small></span><span class="' +
      g.result +
      '">' +
      g.result +
      (g.diff ? " " + (g.diff > 0 ? "+" : "") + g.diff : "") +
      "</span><em>" +
      (g.score ? pct(g.score[g.us]) : "Analiz") +
      "</em><i>↗︎</i>";
    b.title =
      (g.us === "w" ? "Beyaz" : "Siyah") +
      " · " +
      (g.h.Opening || "") +
      " · " +
      (g.score ? "Doğruluk D" + g.mark[0].d : "Analiz et");
  }
  if (!games.length) el.textContent = "Bu filtreyle eşleşen oyun yok.";
}
function filtered() {
  let q = $("query").value.trim().toLowerCase();
  return subset().filter(
    (g) =>
      (!q ||
        [g.opp, g.h.Opening, g.h.ECO].join(" ").toLowerCase().includes(q)) &&
      (!$("paint").value || g.us === $("paint").value) &&
      (!$("outcome").value || g.result === $("outcome").value),
  );
}
function vault() {
  let matches = filtered(),
    left = matches.filter((g) => !g.score).length;
  rows($("allRows"), matches);
  $("found").textContent =
    matches.length + " oyun · " + (matches.length - left) + " analiz hazır";
  $("bulk").textContent = queue
    ? "Analiz sürüyor"
    : left
      ? "Toplu analiz · " + left
      : "Analizler hazır";
  $("bulk").disabled = !!queue || !left;
}
function miniBoard(fen) {
  let c = new Chess(fen),
    el = $("diagram");
  el.replaceChildren();
  for (let i = 0; i < 64; i++) {
    let n = c.turn() === "b" ? 63 - i : i,
      p = c.get("abcdefgh"[n % 8] + (8 - Math.floor(n / 8))),
      s = document.createElement("div");
    s.className = "sq " + (((i % 8) + Math.floor(i / 8)) % 2 ? "dark" : "");
    if (p)
      s.innerHTML =
        '<svg viewBox="0 0 45 45">' +
        pieces[p.color + p.type.toUpperCase()] +
        "</svg>";
    el.append(s);
  }
}
function bars(el, name, value, amount, text, fn) {
  let b = document.createElement(fn ? "button" : "div");
  b.className = "skill";
  if (fn) b.onclick = fn;
  b.innerHTML =
    "<div class=between><span>" +
    esc(name) +
    "</span><b>" +
    esc(value) +
    '</b></div><div class=bar><i style="width:' +
    amount +
    '%"></i></div>' +
    (text ? "<small>" + esc(text) + "</small>" : "");
  el.append(b);
}
function chartRatings(list) {
  let a = list
    .filter((g) => g.rating && g.speed === list[0].speed)
    .slice(0, 20)
    .reverse()
    .map((g) => g.rating + g.diff);
  $("rating").textContent = a.at(-1) || "—";
  let min = Math.min(...a),
    max = Math.max(...a),
    pts = a.map((n, i) => [
      5 + (310 * i) / Math.max(1, a.length - 1),
      74 - (61 * (n - min)) / Math.max(1, max - min),
    ]);
  $("spark").innerHTML =
    a.length > 1
      ? '<svg viewBox="0 0 320 86" preserveAspectRatio="none"><defs><linearGradient id=fillbar x1="0" y1="0" x2="0" y2="1"><stop stop-color="#bba6ff" stop-opacity=".3"/><stop offset="1" stop-color="#bba6ff" stop-opacity="0"/></linearGradient></defs><path fill="url(#fillbar)" d="M5 86 L' +
        pts.join(" ") +
        'L315 86Z"/><path stroke="#bba6ff" stroke-width="2.5" fill="none" d="M' +
        pts.join(" ") +
        '"/>' +
        pts
          .map(
            ([x, y], i) =>
              '<circle r="3.5" cx="' +
              x +
              '" cy="' +
              y +
              '" fill="#d9cfff"><title>' +
              a[i] +
              "</title></circle>",
          )
          .join("") +
        "</svg>"
      : "";
  $("ratingLabel").textContent =
    ({
      rapid: "Hızlı",
      blitz: "Blitz",
      bullet: "Bullet",
      classical: "Klasik",
      correspondence: "Yazışmalı",
    }[list[0]?.speed] || "Son") + " puanı";
}
function remember(x, ok) {
  let key = x.fen,
    old = quizStats[key]?.level || 0,
    level = ok ? Math.min(4, old + 1) : 0;
  quizStats[key] = {
    level,
    due: Date.now() + [0, 1, 3, 7, 14][level] * 86400000,
  };
  try {
    localStorage.setItem("hamle.cards", JSON.stringify(quizStats));
  } catch {
    sessionOnly = true;
  }
}
function dashboard() {
  if (view === "arena") return;
  $("identity").textContent = (account || "Misafir") + "  /  LICHESS";
  $("profile").textContent = account[0]?.toUpperCase() || "H";
  if (view === "vault") {
    vault();
    return;
  }
  let list = subset(),
    doneList = list.filter((g) => g.score),
    items = doneList.flatMap((g) => g.study),
    sets = groups(items),
    due = items.filter((x) => !(quizStats[x.fen]?.due > Date.now()));
  let bestset = groups(due)[0] || sets[0],
    x = bestset?.sort((a, b) => b.drop - a.drop)[0],
    g = list.find((z) => z.id === x?.id) || list[0];
  if (view === "home") {
    $("focusTitle").textContent = x
      ? "GÜNÜN KONUMU   /   " +
        (new Chess(x.fen).turn() === "w" ? "BEYAZ" : "SİYAH") +
        " OYNAR"
      : "İLK ADIM";
    $("focusTopic").textContent = x ? lessons[x.t][0] : "Bir oyun incele";
    $("focusTip").textContent = x
      ? lessons[x.t][1]
      : "Maçını incele, kritik hamlelerini bul ve bu konumları tekrar çöz.";
    $("focusData").textContent = x
      ? g.opp + "  ·  " + x.fen.split(" ")[5] + ". hamle  ·  D" + x.depth
      : g?.opp || "Oyun aç";
    miniBoard(x?.fen || new Chess().fen());
    $("solve").textContent = x ? "Konumu çöz　↗︎" : "Oyunlara git　↗︎";
    $("solve").onclick = $("diagram").onclick = () =>
      x ? practice([x]) : navigate("vault");
    $("inspect").hidden = !g;
    $("inspect").onclick = () => visit(g, x?.i);
    $("sampleSize").textContent = list.length + " oyun";
    $("average").textContent = pct(
      averageOf(doneList.map((g) => g.score[g.us]).filter((n) => n != null)),
    );
    chartRatings(list);
    let [w, d, l] = ["G", "B", "M"].map(
      (v) => list.filter((g) => g.result === v).length,
    );
    $("wdl").innerHTML =
      "<div class=bar>" +
      [w, d, l]
        .map(
          (n) =>
            '<i style="width:' +
            (100 * n) / Math.max(1, list.length) +
            '%"></i>',
        )
        .join("") +
      "</div><div class=between><span>" +
      w +
      " galibiyet</span><span>" +
      d +
      " beraberlik</span><span>" +
      l +
      " mağlubiyet</span></div>";
    $("metricInfo").textContent =
      "Doğruluk · " + doneList.length + " analizli oyun";
    rows($("recent"), list.slice(0, 5));
    $("themes").replaceChildren();
    if (!sets.length)
      $("themes").textContent =
        "Analizler tamamlandığında kritik konumlar burada görünür.";
    for (let set of sets.slice(0, 4))
      bars(
        $("themes"),
        lessons[set[0].t][0],
        set.length + " konum",
        (100 * set.length) / sets[0].length,
        new Set(set.map((x) => x.id)).size + " oyunda görüldü",
        () => practice(set.slice(0, 5)),
      );
    return;
  }
  $("trainingNote").textContent =
    doneList.length +
    " analiz · " +
    items.length +
    " kritik konum · " +
    due.length +
    " bugün çözülmeye hazır. İlk denemede bildiklerin 1, 3, 7 ve 14 gün sonra tekrar gelir.";
  $("scheduled").textContent = due.length
    ? "Bugünkü set · " + Math.min(5, due.length)
    : "Oyunları incele";
  $("scheduled").onclick = () =>
    due.length
      ? practice(due.sort((a, b) => b.drop - a.drop).slice(0, 5))
      : navigate("vault");
  for (let id of ["topics", "phaseStats", "openings", "timeStats"])
    $(id).replaceChildren();
  for (let set of sets)
    bars(
      $("topics"),
      lessons[set[0].t][0],
      set.length + " konum ↗︎",
      (100 * set.length) / sets[0].length,
      lessons[set[0].t][1],
      () => practice(set),
    );
  let phases = doneList.flatMap((g) => g.phases);
  for (let k of ["Açılış", "Oyun ortası", "Oyun sonu"]) {
    let vals = phases.filter(([v]) => k === v).map((p) => p[1]);
    bars(
      $("phaseStats"),
      k,
      pct(averageOf(vals)),
      averageOf(vals) || 0,
      vals.length + " hamle · ortalama hamle doğruluğu",
    );
  }
  let openings = new Map();
  for (let g of list) {
    if (!openings.has(g.opening)) openings.set(g.opening, []);
    openings.get(g.opening).push(g);
  }
  for (let [key, arr] of [...openings]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 5)) {
    let n = arr.filter((g) => g.result === "G").length;
    bars(
      $("openings"),
      key,
      n + " / " + arr.length + " galibiyet",
      (n / arr.length) * 100,
      "",
      () => {
        $("query").value = key;
        $("outcome").value = $("paint").value = "";
        navigate("vault");
      },
    );
  }
  let timed = doneList.flatMap((g) => g.timed);
  if (!timed.length) $("timeStats").textContent = "Saat verili analiz yok.";
  else if (timed.every((z) => z[0] >= 30))
    $("timeStats").textContent =
      "İncelenen hamlelerde süre 30 saniyenin altına düşmedi.";
  for (let low of [true, false]) {
    let set = timed.filter((z) => z[0] < 30 === low);
    if (!set.length) continue;
    let avg = averageOf(set.map((z) => z[1]));
    bars(
      $("timeStats"),
      low ? "30 saniyenin altında" : "En az 30 saniye varken",
      pct(avg),
      avg,
      set.length +
        " hamle · ortalama " +
        averageOf(set.map((z) => z[2])).toFixed(1) +
        " sn düşünme",
    );
  }
}
function bindHub() {
  document
    .querySelectorAll("[data-to]")
    .forEach((b) => (b.onclick = () => navigate(b.dataset.to)));
  $("profile").onclick = $("connection").onclick = () => {
    pause();
    $("storage").textContent = sessionOnly
      ? "Kalıcı kayıt sınırlı."
      : "Analizler bu bilgisayarda saklanır.";
    $("prefs").showModal();
  };
  $("accuracyHelp").onclick = () => $("method").showModal();
  $("format").onchange = () => {
    $("query").value = $("paint").value = $("outcome").value = "";
    dashboard();
  };
  for (let id of ["query", "outcome", "paint"]) $(id).oninput = vault;
  $("bulk").onclick = batch;
  $("cancelBatch").onclick = () => {
    if (queue) {
      queue.terminate();
      queue = null;
    }
    $("job").hidden = true;
    dashboard();
  };
  $("drill").onclose = () => dashboard();
}
async function batch() {
  if (queue) return;
  let pending = filtered().filter((g) => !g.score);
  if (!pending.length) return;
  let w = (queue = new Worker(engine));
  $("cancelBatch").textContent = "Durdur";
  $("job").hidden = false;
  $("jobStatus").textContent = "Stockfish başlatılıyor…";
  vault();
  let n = 0;
  try {
    await ask(w, "uci", "uciok");
    await ask(w, "isready", "readyok");
    for (let g of pending) {
      if (g.score) {
        n++;
        continue;
      }
      let data = [];
      w.postMessage("ucinewgame");
      for (let i = 0; i < g.moves.length; i++) {
        if (queue !== w) return;
        $("jobStatus").textContent =
          n +
          1 +
          " / " +
          pending.length +
          " · " +
          g.opp +
          " · " +
          (i + 1) +
          " / " +
          g.moves.length +
          " hamle · D11";
        data.push(pack(await search(w, i, 11, g.moves)));
      }
      if (queue !== w) return;
      cache(g, data);
      n++;
      dashboard();
    }
    $("jobStatus").textContent = n + " oyun tamamlandı.";
  } catch (e) {
    $("jobStatus").textContent = "Analiz durdu. " + e.message;
  }
  if (queue === w) {
    w.terminate();
    queue = null;
    $("cancelBatch").textContent = "Kapat";
    dashboard();
  }
}
function coachPanel(box, r) {
  let [a, b] = r.lines,
    main = r.best ? a : b,
    reply = a.moves[1],
    answer = main.moves[1],
    last = main.moves[2],
    m = hist[r.i];
  let panel = document.createElement("div");
  panel.className = "coachBox";
  panel.innerHTML = "<span class=eyebrow>KONUMU İNCELE</span><p hidden></p>";
  let output = panel.querySelector("p");
  function option(title, txt) {
    button(panel, title, () => {
      pause();
      output.hidden = false;
      output.textContent = txt;
    });
  }
  option(
    "Tehdit ne?",
    reply
      ? label(reply) + " · " + reason(reply)
      : "Motor bu hamleden sonra başka bir cevap göstermiyor.",
  );
  option(
    "Plan ne?",
    main.moves[0].san +
      " · " +
      reason(main.moves[0]) +
      (answer
        ? " " +
          label(answer) +
          " gelirse " +
          (last
            ? label(last) + " ile devam et. " + reason(last)
            : "bu konumu değerlendir.")
        : "") +
      concrete(main),
  );
  option("Ne çalışayım?", lessons[topic(r)][1]);
  option("Kırılma anı", turningPoint());
  if (
    r.i > 0 &&
    current().clocks?.[r.i - 2] != null &&
    current().clocks?.[r.i] != null
  ) {
    let t = current().clocks,
      inc = Number(current().h.TimeControl?.split("+")[1] || 0);
    option(
      "Süre",
      label(m) +
        " için yaklaşık " +
        Math.max(0, t[r.i - 2] + inc - t[r.i]).toFixed(1) +
        " saniye kullanıldı. Hamleden sonra " +
        t[r.i] +
        " saniye kaldı.",
    );
  }
  box.querySelector(".coach").after(panel);
}

const syncKey = "hamle.sync.v1";
let account = "",
  library = [],
  automatic = false,
  busy = false,
  cycle,
  delayUntil = 0,
  failed = 0,
  stamp = 0,
  offline = false;
try {
  let old = JSON.parse(localStorage.getItem(syncKey) || "{}");
  if (/^[\w-]{2,30}$/.test(old.account || "")) {
    account = old.account;
    automatic = old.on !== false;
    stamp = old.stamp || 0;
    library = old.data || [];
  }
} catch {}
$("user").value = account;
$("auto").checked = automatic;
function saveSync() {
  try {
    localStorage.setItem(
      syncKey,
      JSON.stringify({ account, on: automatic, stamp, data: library }),
    );
    offline = false;
  } catch {
    offline = true;
  }
}
function ident(part) {
  return (
    part.match(/\[GameId "([a-zA-Z0-9]{8})"\]/)?.[1] ||
    part.match(/lichess\.org\/(?:game\/)?(\w{8})/)?.[1]
  );
}
function records(raw, who) {
  let seenIds = new Set();
  return raw
    .trim()
    .split(/\n(?=\[Event ")/)
    .filter((p) => {
      let id = ident(p);
      if (
        !id ||
        seenIds.has(id) ||
        !/^\[Result "(1-0|0-1|1\/2-1\/2)"\]/m.test(p) ||
        !["White", "Black"].some((k) =>
          p
            .toLowerCase()
            .includes("[" + k.toLowerCase() + ' "' + who.toLowerCase() + '"]'),
        )
      )
        return false;
      seenIds.add(id);
      return true;
    });
}
function say(t, err = false) {
  $("connection").textContent = err
    ? "Çevrimdışı"
    : busy && t.includes("ediliyor")
      ? "Bağlanıyor"
      : !automatic
        ? "Eşitleme kapalı"
        : stamp
          ? "Eşitlendi"
          : "Yerel arşiv";
  $("connection").classList.toggle("off", err);
  $("syncText").textContent =
    t + (offline ? " · Kayıt yalnızca bu oturumda." : "");
  $("syncText").style.color = err ? "#ff9479" : "#bbf78a";
  $("syncMeta").textContent =
    (account || "Misafir") +
    " · " +
    library.length +
    " oyun" +
    (stamp
      ? " · Son kontrol " +
        new Date(stamp).toLocaleString("tr-TR", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : " · Ön yükleme");
  $("library").disabled = !library.length;
}
function showArchive() {
  if (!library.length) return;
  $("user").value = account;
  $("prefs").close();
  listGames(archive);
  selectGame();
  navigate("arena");
  $("latest").hidden = true;
}
function schedule() {
  clearTimeout(cycle);
  if (automatic && account)
    cycle = setTimeout(
      () => sync(),
      Math.max(delayUntil - Date.now(), 120000 * Math.min(8, 2 ** failed)),
    );
}
async function sync(explicit = false, who = account) {
  who = who.trim().toLowerCase();
  if (!/^[\w-]{2,30}$/.test(who)) {
    $("error").textContent = "Kullanıcı adını kontrol et.";
    return;
  }
  if (busy) return;
  if (Date.now() < delayUntil) {
    say("Lichess istek sınırı · Lütfen iki dakika bekle.", true);
    return;
  }
  clearTimeout(cycle);
  busy = true;
  $("fetchGames").disabled = $("refresh").disabled = true;
  say("Lichess kontrol ediliyor…");
  if (explicit) $("error").textContent = "Oyunlar getiriliyor…";
  let prior = games;
  try {
    let response = await desktopFetch("games", who);
    if (response.status === 429) delayUntil = Date.now() + 125000;
    if (!response.ok)
      throw Error(
        response.status === 429
          ? "İstek sınırı. Bir süre sonra tekrar denenecek."
          : "Lichess bağlantı hatası (" + response.status + ").",
      );
    let raw = await response.text(),
      incoming = records(raw, who);
    if (!incoming.length) throw Error("Bitmiş standart oyun bulunamadı.");
    let same = account === who,
      previous = same ? library : [],
      known = new Set(previous.map(ident)),
      added = incoming.filter((p) => !known.has(ident(p)));
    let merged = [
      ...new Map([...incoming, ...previous].map((p) => [ident(p), p])).values(),
    ].slice(0, 100);
    if (same && merged.join() === library.join() && !explicit) {
      stamp = Date.now();
      failed = 0;
      saveSync();
      say("Güncel · Yeni oyun yok.");
      return;
    }
    let incomingGames = compactArchive(merged);
    if (incomingGames.length !== merged.length)
      throw Error("Oyunların bir kısmı okunamadı. Önceki liste korundu.");
    let active = current(),
      wasArchive = previous.some((p) => ident(p) === active?.h.GameId);
    if (!account) {
      automatic = true;
      $("auto").checked = true;
    }
    library = merged;
    account = who;
    stamp = Date.now();
    failed = 0;
    saveSync();
    register(incomingGames);
    if ((explicit && prior === games) || !active) {
      $("dialog").close();
      $("error").textContent = "";
      showArchive();
      navigate("vault");
    } else if (wasArchive && added.length) {
      let pos = incomingGames.findIndex((g) => g.h.GameId === active.h.GameId);
      if (pos < 0) {
        pos = incomingGames.length;
        incomingGames.push(active);
      }
      listGames(incomingGames);
      $("games").value = String(pos);
    }
    if (added.length && !explicit) $("latest").hidden = false;
    say(
      added.length
        ? added.length + " yeni oyun alındı."
        : "Güncel · Yeni oyun yok.",
    );
    if (explicit) $("error").textContent = "";
  } catch (e) {
    failed = Math.min(failed + 1, 3);
    let t =
      (e instanceof TypeError || e.name === "TimeoutError"
        ? "Bağlantı kurulamadı."
        : e.message) + (library.length ? " Kayıtlı oyunlar duruyor." : "");
    say(t, true);
    if (explicit) $("error").textContent = t;
  } finally {
    busy = false;
    $("fetchGames").disabled = $("refresh").disabled = false;
    schedule();
  }
}
$("fetchGames").onclick = () => sync(true, $("user").value);
$("refresh").onclick = () => {
  if (account) sync();
  else {
    $("prefs").close();
    $("open").click();
  }
};
$("library").onclick = $("latest").onclick = showArchive;
$("auto").onchange = () => {
  automatic = $("auto").checked;
  saveSync();
  schedule();
  if (automatic && account) sync();
  else say("Otomatik kontrol kapalı.");
};
window.addEventListener("online", () => {
  if (automatic && account) sync();
});
document.addEventListener("visibilitychange", () => {
  if (
    !document.hidden &&
    automatic &&
    account &&
    Date.now() - stamp > 120000 &&
    failed === 0
  )
    sync();
});
bindHub();
try {
  if (library.length) {
    register(compactArchive(library));
    listGames(archive);
    selectGame();
  } else parse(sample, true);
} catch (e) {
  console.error(e);
  parse(sample, true);
}
recover();
navigate(library.length ? "home" : "arena");
if (!library.length) $("dialog").showModal();
say(automatic ? "Kayıtlı oyunlar açıldı." : "Otomatik kontrol kapalı.");
if (automatic && account) sync();
