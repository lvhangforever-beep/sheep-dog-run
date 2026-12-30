/* ============================================================
   牧场互动 · 黑脸小羊（p5.js 版）
   ------------------------------------------------------------
   运行环境：Processing 的 p5.js 模式 / p5.js Web Editor
   目录结构：
     meadow-sheep-p5/
       ├─ index.html
       └─ sketch.js
   交互：
     1 撒草模式 · 点击草坡投放草堆
     2 牧羊犬模式 · 鼠标拖动放牧，羊边跑边消化
     0 / 空格 回到默认漫步
     R 重置场景
   ============================================================ */

let sheep = [];
let flowers = [];
let clouds = [];
let grassPiles = [];
let particles = [];

let mode = 0;                 // 0 默认漫步 / 1 撒草 / 2 牧羊犬
let totalFeedCount = 0;
let fullSheepCount = 0;

let bgLayer = null;           // 天空 + 远山 + 草坡 + 纹理的静态图层
let bgTimer = null;

let S = 1;                    // 全局视觉缩放（基于画布尺寸）
let uiH = 44;                 // 顶部提示条高度

const SHEEP_N = 7;
const MAX_PILES = 6;
const FONT = '"PingFang SC","Microsoft YaHei","Hiragino Sans GB","Noto Sans SC",sans-serif';

/* ============================================================
   生命周期
   ============================================================ */

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  noCursor();
  textFont(FONT);
  computeScale();
  spawnClouds();
  buildBackground();
  spawnFlowers();
  spawnSheep();
}

function draw() {
  image(bgLayer, 0, 0, width, height);

  // 云
  for (let c of clouds) {
    c.update();
    c.display();
  }

  // 草堆
  for (let i = grassPiles.length - 1; i >= 0; i--) {
    const p = grassPiles[i];
    p.update();
    if (p.life <= 0) grassPiles.splice(i, 1);
    else p.display();
  }

  // 花
  for (let f of flowers) {
    f.update(mouseX, mouseY);
    f.display();
  }

  // 羊群：先统一更新，再统一绘制
  for (let s of sheep) s.update(sheep);

  let curFull = 0;
  for (let s of sheep) {
    s.display();
    if (s.full) curFull++;
  }
  fullSheepCount = curFull;

  // 粒子
  updateParticles();

  // 光标
  if (mode === 1) drawCursorGrass(mouseX, mouseY);
  else if (mode === 2) drawCursorDog(mouseX, mouseY);
  else drawCursorDot(mouseX, mouseY);

  drawHUD();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  computeScale();
  layoutAfterResize();
  if (bgTimer) clearTimeout(bgTimer);
  bgTimer = setTimeout(buildBackground, 150);
}

function computeScale() {
  S = constrain(Math.min(width / 1000, height / 750), 0.55, 1.8);
  uiH = Math.round(constrain(44 * S, 38, 56));
}

/* 地形：一条从左到右抬升的草坡 */
function slopeY(x) {
  return height * 0.40 + (x / Math.max(width, 1)) * height * 0.20 + Math.sin(x * 0.008) * 16 * S;
}

/* ============================================================
   初始化
   ============================================================ */

function spawnClouds() {
  clouds = [];
  for (let i = 0; i < 12; i++) {
    clouds.push(new Cloud(
      random(width),
      random(20, height * 0.30),
      random(0.6, 1.35),
      random(0.08, 0.30)
    ));
  }
}

function spawnFlowers() {
  flowers = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const x = map(i, 0, n - 1, 70 * S, width - 70 * S) + random(-26, 26) * S;
    const dy = random(40, 165);
    flowers.push(new Flower(constrain(x, 40, width - 40), slopeY(x) + dy * S, random(0.55, 0.85), dy));
  }
}

function spawnSheep() {
  sheep = [];
  const minGap = 168 * S;
  for (let i = 0; i < SHEEP_N; i++) {
    let x = width * 0.5;
    let y = height * 0.65;
    // 出生点采样：尽量互相分开
    for (let attempt = 0; attempt < 220; attempt++) {
      x = random(90 * S, width - 90 * S);
      const lo = slopeY(x) + 70 * S;
      const hi = height - 100 * S;
      if (hi <= lo) continue;
      y = random(lo, hi);
      let ok = true;
      for (let s of sheep) {
        if (dist(x, y, s.pos.x, s.pos.y) < minGap) { ok = false; break; }
      }
      if (ok) break;
    }
    sheep.push(new Sheep(x, y));
  }
  for (let s of sheep) s.pickTarget(sheep);
}

function layoutAfterResize() {
  for (let f of flowers) {
    f.x = constrain(f.x, 40, width - 40);
    f.y = slopeY(f.x) + f.dy * S;
  }
  for (let s of sheep) {
    const sz = s.size;
    s.pos.x = constrain(s.pos.x, 60 * sz, width - 60 * sz);
    const lo = slopeY(s.pos.x) + 50 * sz;
    const hi = Math.max(lo, height - 74 * sz);
    s.pos.y = constrain(s.pos.y, lo, hi);
    s.pickTarget(sheep);
  }
  grassPiles = [];
  particles = [];
}

/* ============================================================
   静态背景烘焙：天空 / 远山 / 草坡 / 草点 / 草丛 / 碎花
   ============================================================ */

function buildBackground() {
  if (bgLayer) bgLayer.remove();
  const g = createGraphics(width, height);
  g.pixelDensity(1);
  g.noStroke();

  // --- 天空渐变 ---
  const skyBottom = height * 0.64;
  const skyTopCol = color(160, 216, 245);
  const skyBotCol = color(230, 247, 253);
  for (let y = 0; y < skyBottom; y += 2) {
    const t = y / skyBottom;
    g.stroke(lerpColor(skyTopCol, skyBotCol, t));
    g.strokeWeight(2);
    g.line(0, y, width, y);
  }
  g.noStroke();

  // --- 远山（两层） ---
  drawRidge(g, height * 0.305, 26 * S, color(188, 220, 200, 215));
  drawRidge(g, height * 0.345, 17 * S, color(166, 206, 176, 228));

  // --- 草坡 ---
  const grassTop = color(170, 212, 64);
  const grassDeep = color(56, 126, 38);
  for (let x = 0; x < width; x += 3) {
    const top = slopeY(x);
    for (let y = top; y < height; y += 5) {
      const t = constrain(((y - top) / Math.max(height - top, 1)) * 1.12, 0, 1);
      g.stroke(lerpColor(grassTop, grassDeep, t));
      g.strokeWeight(6);
      g.line(x, y, x + 3, y);
    }
  }
  g.noStroke();

  // --- 草点 ---
  randomSeed(1234);
  for (let i = 0; i < 9000; i++) {
    const x = random(width);
    const y = random(height);
    const top = slopeY(x);
    if (y <= top + 5) continue;
    const depth = (y - top) / Math.max(height - top, 1);
    if (random(1) < depth * 0.45) continue;
    g.fill(74 + random(-22, 24), 148 + random(-32, 38), 42 + random(-16, 18), random(45, 125));
    const r = random(1.4, 3.1);
    g.ellipse(x, y, r, r * random(0.7, 1.3));
  }

  // --- 草丛 ---
  randomSeed(77);
  g.strokeCap(ROUND);
  for (let i = 0; i < 170; i++) {
    const x = random(width);
    const top = slopeY(x) + 14 * S;
    if (top > height - 12) continue;
    const y = random(top, height);
    const sc = random(0.7, 1.3) * S;
    g.push();
    g.translate(x, y);
    g.scale(sc);
    g.stroke(52, 112, 44, 190);
    g.strokeWeight(2.2);
    for (let k = 0; k < 4; k++) {
      const a = map(k, 0, 3, -0.7, 0.7);
      const len = random(10, 18);
      g.line(0, 0, Math.sin(a) * len, -Math.cos(a) * len);
    }
    g.pop();
  }

  // --- 小碎花 ---
  randomSeed(31);
  for (let i = 0; i < 34; i++) {
    const x = random(width);
    const y0 = slopeY(x) + 30 * S;
    if (y0 > height - 26) continue;
    const y = random(y0, height - 16);
    g.push();
    g.translate(x, y);
    g.noStroke();
    g.fill(252, 244, 196, 205);
    for (let k = 0; k < 5; k++) {
      g.rotate(TWO_PI / 5);
      g.ellipse(4.6 * S, 0, 6.4 * S, 4.4 * S);
    }
    g.fill(255, 202, 96);
    g.ellipse(0, 0, 4.6 * S, 4.6 * S);
    g.pop();
  }

  bgLayer = g;
  randomSeed(Math.floor(Math.random() * 9973));
}

function drawRidge(g, baseY, amp, col) {
  g.push();
  g.noStroke();
  g.fill(col);
  g.beginShape();
  g.vertex(0, baseY);
  for (let x = 0; x <= width; x += 26) {
    const y = baseY + Math.sin(x * 0.0042 + 1.1) * amp + Math.sin(x * 0.011 + 0.4) * amp * 0.42;
    g.vertex(x, y);
  }
  g.vertex(width, baseY);
  g.vertex(width, height * 0.55);
  g.vertex(0, height * 0.55);
  g.endShape(CLOSE);
  g.pop();
}

/* ============================================================
   云
   ============================================================ */

class Cloud {
  constructor(x, y, s, v) {
    this.x = x;
    this.y = y;
    this.s = s;
    this.v = v;
  }

  update() {
    this.x += this.v * S;
    const w = 240 * this.s * S;
    if (this.x > width + w) {
      this.x = -w;
      this.y = random(20, height * 0.30);
    }
  }

  display() {
    push();
    translate(this.x, this.y);
    scale(this.s * S);
    noStroke();
    fill(255, 255, 255, 218);
    ellipse(-40, 10, 70, 45);
    ellipse(-10, -5, 85, 60);
    ellipse(30, 0, 90, 65);
    ellipse(65, 12, 70, 45);
    ellipse(10, 18, 100, 40);
    fill(255, 255, 255, 165);
    ellipse(0, 22, 120, 36);
    pop();
  }
}

/* ============================================================
   花：靠近鼠标时缓缓张开
   ============================================================ */

class Flower {
  constructor(x, y, scaleF, dy) {
    this.x = x;
    this.y = y;
    this.dy = dy;
    this.scaleF = scaleF;
    this.open = 0.12;
    this.easing = 0.07;
  }

  update(mx, my) {
    const radius = 200 * this.scaleF * S;
    const d = dist(mx, my, this.x, this.y);
    let target = map(d, 0, radius, 1, 0, true);
    target = constrain(target, 0, 1);
    target = lerp(0.08, 1, target);
    this.open += (target - this.open) * this.easing;
  }

  display() {
    push();
    translate(this.x, this.y);
    scale(this.scaleF * S);
    this.stem();
    this.bloom();
    pop();
  }

  stem() {
    stroke(52, 148, 46);
    strokeWeight(18);
    strokeCap(ROUND);
    line(0, 18, 0, 128);
    noStroke();
    fill(52, 148, 46);
    push();
    translate(0, 78);
    rotate(-0.62 - this.open * 0.12);
    ellipse(-36, 0, 82, 36);
    pop();
    push();
    translate(0, 104);
    rotate(0.56 + this.open * 0.12);
    ellipse(36, 0, 82, 36);
    pop();
  }

  bloom() {
    const petals = 4;
    const spread = map(this.open, 0, 1, 0.1, 1);
    for (let i = 0; i < petals; i++) {
      push();
      rotate(-HALF_PI + map(i, 0, petals, 0, TWO_PI));
      translate(map(this.open, 0, 1, 14, 46) * spread, 0);
      const pw = map(this.open, 0, 1, 28, 72);
      const ph = map(this.open, 0, 1, 34, 86);
      fill(250, 210, 30);
      ellipse(0, 0, pw + 12, ph + 12);
      fill(22, 158, 238);
      ellipse(0, 0, pw, ph);
      fill(240, 162, 200);
      ellipse(0, 0, pw * 0.55, ph * 0.55);
      fill(250, 220, 82);
      ellipse(0, -ph * 0.15, pw * 0.18, ph * 0.18);
      pop();
    }
    const core = map(this.open, 0, 1, 22, 40);
    fill(250, 210, 30);
    ellipse(0, 0, core, core);
    fill(255);
    for (let i = 0; i < 6; i++) {
      const a = map(i, 0, 6, 0, TWO_PI);
      ellipse(Math.cos(a) * core * 0.22, Math.sin(a) * core * 0.22, core * 0.12, core * 0.12);
    }
  }
}

/* ============================================================
   草堆
   ============================================================ */

class GrassPile {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.life = 1;                 // 1 → 0，约 9 秒自然枯萎
    this.blades = [];
    for (let i = 0; i < 9; i++) {
      this.blades.push({
        a: map(i, 0, 8, -0.95, 0.95),
        len: random(15, 28)
      });
    }
  }

  update() {
    this.life -= 1 / (60 * 9);
    if (this.life < 0) this.life = 0;
  }

  display() {
    const t = constrain(this.life, 0, 1);
    push();
    translate(this.x, this.y);
    scale(S);
    noStroke();
    fill(48, 84, 40, 70);
    ellipse(0, 4, 46, 12);

    const col = lerpColor(color(104, 176, 62), color(198, 178, 76), 1 - t);
    stroke(col);
    strokeWeight(3);
    strokeCap(ROUND);
    for (let b of this.blades) {
      const len = b.len * (0.5 + 0.5 * t);
      line(0, 0, Math.sin(b.a) * len, -Math.cos(b.a) * len);
    }
    pop();
  }
}

/* ============================================================
   小羊
   ============================================================ */

class Sheep {
  constructor(x, y) {
    this.pos = createVector(x, y);
    this.target = createVector(x, y);
    this.heading = random(-PI, PI);
    this.facing = 1;
    this.baseScale = random(0.72, 0.92);
    this.growth = 0;
    this.eatenCount = 0;
    this.full = false;

    this.eatCd = 0;
    this.digestCd = 0;
    this.fullTimer = 0;
    this.mehTimer = 0;
    this.flash = 0;

    this.bob = random(TWO_PI);
    this.headAngle = 0.55;
    this.legPhase = random(TWO_PI);
    this.chewPhase = random(TWO_PI);
    this.retarget = int(random(40, 260));

    // 羊毛纹理在构造时固定，避免每帧随机导致的抖动
    this.wool = [];
    for (let i = 0; i < 7; i++) {
      this.wool.push({ x: random(-28, 28), y: random(-20, 16), r: random(9, 13) });
    }
  }

  get size() {
    return this.baseScale * (1 + this.growth * 0.85) * S;
  }

  update(flock) {
    const sz = this.size;
    let speed = 0.55 * S;
    let fleeing = false;

    /* --- 牧羊犬驱赶 --- */
    if (mode === 2) {
      const d = dist(mouseX, mouseY, this.pos.x, this.pos.y);
      if (d < 185 * sz) {
        fleeing = true;
        this.mehTimer = 14;
        speed = 3.9 * S;
        const away = createVector(this.pos.x - mouseX, this.pos.y - mouseY);
        const ang = away.magSq() > 0.01 ? Math.atan2(away.y, away.x) : random(TWO_PI);
        this.target.set(
          this.pos.x + Math.cos(ang) * 300 * S,
          this.pos.y + Math.sin(ang) * 300 * S
        );
        this.target.x = constrain(this.target.x, 60 * S, width - 60 * S);
        const lo = slopeY(this.target.x) + 50 * sz;
        this.target.y = constrain(this.target.y, lo, Math.max(lo, height - 72 * sz));

        // 跑动中消化：每约 0.7 秒掉一口
        if (this.digestCd <= 0) {
          if (this.eatenCount > 0) {
            this.eatenCount--;
            this.growth = Math.max(0, this.growth - 0.075);
            this.flash = 0.9;
            if (this.full && this.eatenCount < 8) this.full = false;
          }
          this.digestCd = 42;
        }
      }
    }

    /* --- 找草、吃草 --- */
    let pile = null;
    if (!fleeing && !this.full) pile = nearestPile(this.pos, 340 * S);

    if (!fleeing) {
      if (pile) {
        this.target.set(pile.x, pile.y);
        const d = dist(this.pos.x, this.pos.y, pile.x, pile.y);
        if (d < 34 * sz) {
          speed = 0.10 * S;
          this.headAngle = lerp(this.headAngle, -0.18, 0.2);
          this.chewPhase += 0.35;
          if (this.eatCd <= 0) {
            pile.life -= 0.20;
            this.eatenCount++;
            totalFeedCount++;
            this.growth = Math.min(1, this.growth + 0.085);
            this.flash = 1;
            this.eatCd = 20;
            spawnParticles(pile.x, pile.y - 8 * S, 2);
            if (this.eatenCount >= 8) {
              this.full = true;
              this.fullTimer = 95;
            }
          }
        } else {
          speed = 0.95 * S;
          this.headAngle = lerp(this.headAngle, 0.55, 0.1);
        }
        this.retarget = Math.min(this.retarget, 60);
      } else {
        this.retarget--;
        const dT = dist(this.pos.x, this.pos.y, this.target.x, this.target.y);
        if (dT < 26 * sz) {
          speed *= 0.08;
          this.headAngle = lerp(this.headAngle, 0.92, 0.06);   // 低头歇脚
          this.retarget = Math.min(this.retarget, 40);
        } else {
          this.headAngle = lerp(this.headAngle, 0.55, 0.06);
        }
        if (this.retarget <= 0) {
          this.pickTarget(flock);
          this.retarget = int(random(220, 520));
        }
      }
    }

    /* --- 转向与位移 --- */
    const want = Math.atan2(this.target.y - this.pos.y, this.target.x - this.pos.x);
    this.heading = lerpAngle(this.heading, want, fleeing ? 0.2 : 0.05);
    this.pos.x += Math.cos(this.heading) * speed;
    this.pos.y += Math.sin(this.heading) * speed;

    /* --- 与同伴保持间距 --- */
    for (let o of flock) {
      if (o === this) continue;
      const dx = this.pos.x - o.pos.x;
      const dy = this.pos.y - o.pos.y;
      const d = Math.hypot(dx, dy);
      const wantD = 46 * sz + 44 * o.size;
      if (d > 0.01 && d < wantD) {
        const k = (wantD - d) / wantD * 1.9 * S;
        this.pos.x += dx / d * k;
        this.pos.y += dy / d * k;
      }
    }

    /* --- 活动范围：按当前体型整体留边 --- */
    const hw = 52 * sz;
    const lo = slopeY(this.pos.x) + 46 * sz;
    const hi = height - 74 * sz;
    if (this.pos.x < hw) {
      this.pos.x = hw;
      this.heading = PI - this.heading;
      this.retarget = 0;
    } else if (this.pos.x > width - hw) {
      this.pos.x = width - hw;
      this.heading = PI - this.heading;
      this.retarget = 0;
    }
    if (this.pos.y < lo) {
      this.pos.y = lo;
      this.heading = -this.heading;
      this.retarget = 0;
    } else if (this.pos.y > hi) {
      this.pos.y = hi;
      this.heading = -this.heading;
      this.retarget = 0;
    }

    /* --- 朝向（头在身体左侧，向右走时水平翻转） --- */
    this.facing = Math.cos(this.heading) >= 0 ? -1 : 1;

    /* --- 计时器 --- */
    if (this.eatCd > 0) this.eatCd--;
    if (this.digestCd > 0) this.digestCd--;
    if (this.flash > 0) this.flash -= 0.03;
    if (this.mehTimer > 0) this.mehTimer--;
    if (this.fullTimer > 0) this.fullTimer--;
    this.bob += fleeing ? 0.35 : 0.05;
    this.legPhase += fleeing ? 0.5 : (speed > 0.5 * S ? 0.16 : 0.05);
  }

  /* 挑一个离同伴远、距离适中、且落在草坡内的落脚点 */
  pickTarget(flock) {
    const sz = this.size;
    let best = null;
    let bestScore = -1e9;
    for (let i = 0; i < 20; i++) {
      const x = random(60 * S, width - 60 * S);
      const lo = slopeY(x) + 50 * sz;
      const hi = height - 72 * sz;
      if (hi <= lo) continue;
      const y = random(lo, hi);
      let near = 1e9;
      for (let o of flock) {
        if (o === this) continue;
        near = Math.min(near, Math.hypot(x - o.pos.x, y - o.pos.y));
      }
      const dSelf = Math.hypot(x - this.pos.x, y - this.pos.y);
      const score = near * 0.9 + Math.min(dSelf, 380 * S) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    if (best) this.target.set(best.x, best.y);
  }

  display() {
    const sz = this.size;

    // 地面投影
    push();
    translate(this.pos.x, this.pos.y);
    scale(sz);
    noStroke();
    fill(62, 104, 44, 88);
    ellipse(0, 58, 96, 16);
    pop();

    push();
    translate(this.pos.x, this.pos.y);
    translate(0, Math.sin(this.bob) * 0.9);
    scale(sz);
    scale(this.facing, 1);

    // 四条腿
    stroke(28);
    strokeWeight(6.5);
    strokeCap(ROUND);
    const swing = Math.sin(this.legPhase) * (this.mehTimer > 0 ? 13 : 2.4);
    line(-26, 30, -26 + swing, 60);
    line(26, 30, 26 - swing, 60);
    line(-11, 34, -11 - swing, 64);
    line(13, 34, 13 + swing, 64);

    // 毛团身体
    noStroke();
    fill(246, 240, 228);
    ellipse(-32, 0, 44, 44);
    ellipse(-14, -16, 48, 48);
    ellipse(14, -18, 46, 46);
    ellipse(35, -4, 42, 42);
    ellipse(26, 16, 40, 40);
    ellipse(0, 22, 46, 46);
    ellipse(-22, 18, 40, 40);
    ellipse(0, 2, 64, 56);

    // 羊毛卷纹（固定图案）
    stroke(202, 192, 172);
    strokeWeight(2);
    noFill();
    for (let w of this.wool) {
      arc(w.x, w.y, w.r, w.r, 0, HALF_PI);
    }

    // 黑脸羊头
    push();
    translate(-44, -8);
    rotate(this.headAngle + Math.sin(this.chewPhase) * 0.06);
    if (this.headAngle < 0.3) translate(-2, 2);
    else translate(-4, 12);

    fill(28);
    noStroke();
    ellipse(-13, -15, 17, 9);
    ellipse(11, -15, 15, 9);
    ellipse(0, 0, 35, 41);

    fill(255);
    ellipse(-6, -6, 6, 7);
    ellipse(6, -6, 6, 7);
    fill(16);
    ellipse(-6, -6, 3, 4);
    ellipse(6, -6, 3, 4);

    if (this.mehTimer > 0) {
      fill(232, 122, 122);
      ellipse(0, 11, 9, 11);
    } else {
      const open = 4 + Math.sin(this.chewPhase) * 2.4;
      fill(250, 240, 222);
      ellipse(0, 12, 7, open);
      fill(62, 52, 46);
      ellipse(0, 13 + open * 0.3, 3, 2.5);
    }
    pop();

    // 长胖的闪光
    if (this.flash > 0) {
      push();
      translate(-40, -70);
      noStroke();
      fill(255, 232, 90, this.flash * 235);
      for (let i = 0; i < 5; i++) {
        const a = map(i, 0, 5, 0, TWO_PI);
        ellipse(Math.cos(a) * 14, Math.sin(a) * 14, 5, 5);
      }
      pop();
    }

    // “吃饱了~”气泡
    if (this.fullTimer > 0) {
      push();
      translate(0, -86);
      scale(this.facing, 1);
      rectMode(CENTER);
      fill(255, 251, 214, 238);
      stroke(120, 90, 20);
      strokeWeight(1.5);
      rect(0, 0, 80, 28, 8);
      line(-10, 12, -18, 21);
      line(-6, 13, -12, 23);
      rectMode(CORNER);
      noStroke();
      fill(92, 62, 12);
      textAlign(CENTER, CENTER);
      textSize(14);
      text('吃饱了~', 0, 0);
      textAlign(LEFT, BASELINE);
      pop();
    }

    // “咩~!”气泡
    if (this.mehTimer > 0) {
      push();
      translate(-52, -66);
      scale(this.facing, 1);
      rectMode(CENTER);
      fill(255, 255, 255, 232);
      stroke(40);
      strokeWeight(1.5);
      rect(0, 0, 54, 32, 9);
      line(-9, 13, -17, 22);
      line(-5, 14, -11, 24);
      rectMode(CORNER);
      noStroke();
      fill(30);
      textAlign(CENTER, CENTER);
      textSize(15);
      text('咩~!', 0, 0);
      textAlign(LEFT, BASELINE);
      pop();
    }

    pop();

    // 头顶计数（不随体型缩放）
    push();
    noStroke();
    fill(40, 60, 34, 190);
    textSize(12);
    textAlign(CENTER, BASELINE);
    text(this.eatenCount + (this.full ? ' ✓' : ''), this.pos.x, this.pos.y - 82 * sz);
    textAlign(LEFT, BASELINE);
    pop();
  }
}

/* ============================================================
   粒子：吃东西时冒爱心 / 星星
   ============================================================ */

function spawnParticles(x, y, n) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x + random(-8, 8) * S,
      y: y + random(-4, 4) * S,
      vx: random(-1.0, 1.0) * S,
      vy: random(-2.3, -1.0) * S,
      life: 1,
      heart: random() < 0.55,
      rot: random(-0.35, 0.35),
      s: random(0.65, 1.1) * S
    });
  }
  if (particles.length > 160) particles.splice(0, particles.length - 160);
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.022 * S;
    p.life -= 0.021;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    push();
    translate(p.x, p.y);
    scale(p.s);
    rotate(p.rot);
    noStroke();
    if (p.heart) {
      fill(240, 118, 150, 235 * p.life);
      beginShape();
      vertex(0, 3.4);
      bezierVertex(-7, -3, -3.4, -8.4, 0, -4);
      bezierVertex(3.4, -8.4, 7, -3, 0, 3.4);
      endShape(CLOSE);
    } else {
      fill(255, 214, 92, 235 * p.life);
      beginShape();
      for (let k = 0; k < 10; k++) {
        const a = -HALF_PI + k * PI / 5;
        const r = (k % 2 === 0) ? 6 : 2.6;
        vertex(Math.cos(a) * r, Math.sin(a) * r);
      }
      endShape(CLOSE);
    }
    pop();
  }
}

/* ============================================================
   光标
   ============================================================ */

function drawCursorDot(mx, my) {
  push();
  translate(mx, my);
  noStroke();
  fill(255, 255, 255, 225);
  ellipse(0, 0, 12 * S, 12 * S);
  fill(42);
  ellipse(0, 0, 5 * S, 5 * S);
  pop();
}

function drawCursorGrass(mx, my) {
  push();
  translate(mx, my);
  scale(S);
  stroke(45, 130, 40);
  strokeWeight(3);
  strokeCap(ROUND);
  for (let i = 0; i < 5; i++) {
    const a = map(i, 0, 4, -0.55, 0.55);
    const len = 22 + (i % 2) * 6;
    line(0, 8, Math.sin(a) * len, 8 - Math.cos(a) * len);
  }
  noStroke();
  fill(122, 200, 62);
  ellipse(-8, -4, 7, 14);
  ellipse(8, -5, 7, 14);
  ellipse(0, -8, 6, 16);
  pop();
}

function drawCursorDog(mx, my) {
  push();
  translate(mx, my);
  scale(0.82 * S);
  noStroke();
  fill(70, 62, 36, 70);
  ellipse(0, 30, 92, 18);

  const wag = Math.sin(frameCount * 0.28) * 0.35;
  push();
  rotate(wag);
  fill(228, 208, 162);
  stroke(92, 72, 46);
  strokeWeight(1.6);
  beginShape();
  vertex(-38, 10);
  bezierVertex(-64, 8, -58, -26, -34, -18);
  bezierVertex(-44, -6, -40, 4, -28, 8);
  endShape(CLOSE);
  pop();

  fill(236, 219, 176);
  stroke(92, 72, 46);
  strokeWeight(1.6);
  ellipse(-12, 8, 56, 44);
  beginShape();
  vertex(-18, -18);
  bezierVertex(0, -34, 26, -30, 30, -6);
  bezierVertex(34, 12, 28, 26, 10, 28);
  bezierVertex(-6, 30, -22, 22, -22, 4);
  endShape(CLOSE);

  noFill();
  stroke(202, 180, 132);
  strokeWeight(1.2);
  for (let i = 0; i < 3; i++) {
    arc(-8 + i * 10, 8, 20, 26, -0.4, 0.9);
  }

  fill(239, 223, 181);
  stroke(92, 72, 46);
  strokeWeight(1.6);
  rect(-2, 10, 13, 20, 5);
  rect(14, 10, 13, 20, 5);
  ellipse(4, 30, 18, 10);
  ellipse(20, 30, 18, 10);

  push();
  translate(8, -30);
  fill(226, 206, 161);
  stroke(92, 72, 46);
  strokeWeight(1.6);
  beginShape();
  vertex(-18, -10);
  bezierVertex(-34, -12, -34, 10, -18, 12);
  endShape(CLOSE);
  beginShape();
  vertex(18, -12);
  bezierVertex(30, -8, 28, 12, 14, 12);
  endShape(CLOSE);

  fill(241, 227, 187);
  ellipse(0, 0, 44, 40);
  fill(255);
  ellipse(-8, -4, 12, 12);
  ellipse(8, -4, 12, 12);
  fill(30);
  ellipse(-8, -4, 5, 5);
  ellipse(8, -4, 5, 5);

  fill(126, 96, 76);
  stroke(60, 40, 30);
  strokeWeight(1.5);
  beginShape();
  vertex(4, 2);
  bezierVertex(18, 0, 26, 6, 24, 14);
  bezierVertex(22, 20, 10, 22, 4, 16);
  endShape(CLOSE);

  fill(150, 95, 60);
  stroke(70, 40, 25);
  rect(16, 8, 16, 14, 4);

  noStroke();
  fill(232, 132, 122);
  ellipse(6, 18, 8, 5);
  pop();

  pop();
}

/* ============================================================
   HUD
   ============================================================ */

function drawHUD() {
  noStroke();
  fill(0, 0, 0, 100);
  rect(0, 0, width, uiH);

  fill(255);
  textSize(constrain(15 * S, 12, 18));
  textAlign(LEFT, CENTER);
  text('1 撒草 · 2 牧羊犬 · 0 复位 · 点击草坡投放草堆', 18, uiH / 2 + 1);

  const pw = constrain(250 * S, 200, 310);
  const ph = constrain(96 * S, 84, 108);
  const px = 16;
  const py = uiH + 12;

  fill(255, 255, 255, 200);
  rect(px, py, pw, ph, 10);

  fill(48, 64, 48);
  textAlign(LEFT, BASELINE);
  textSize(constrain(14 * S, 11.5, 16));
  text('喂食总次数：' + totalFeedCount, px + 14, py + 26);
  text('已吃饱小羊：' + fullSheepCount + ' / ' + sheep.length, px + 14, py + 50);
  text('当前模式：' + (mode === 0 ? '默认漫步' : mode === 1 ? '撒草' : '牧羊犬'), px + 14, py + 74);

  textAlign(LEFT, BASELINE);
}

/* ============================================================
   交互
   ============================================================ */

function mousePressed() {
  if (mouseY < uiH + 10) return;
  if (mouseX < 16 || mouseX > width - 16) return;
  if (mode !== 1) return;
  plantGrass(mouseX, mouseY);
}

function plantGrass(x, y) {
  if (grassPiles.length >= MAX_PILES) grassPiles.shift();
  const yy = constrain(y, slopeY(x) + 8 * S, height - 16 * S);
  grassPiles.push(new GrassPile(x, yy));
}

function keyPressed() {
  if (key === '1') mode = 1;
  else if (key === '2') mode = 2;
  else if (key === '0' || key === ' ') mode = 0;
  else if (key === 'r' || key === 'R') resetScene();
}

function resetScene() {
  totalFeedCount = 0;
  fullSheepCount = 0;
  grassPiles = [];
  particles = [];
  spawnSheep();
}

/* ============================================================
   工具函数
   ============================================================ */

function nearestPile(pos, maxR) {
  let best = null;
  let bd = maxR;
  for (let p of grassPiles) {
    if (p.life <= 0.06) continue;
    const d = dist(pos.x, pos.y, p.x, p.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > PI) d -= TWO_PI;
  while (d < -PI) d += TWO_PI;
  return a + d * t;
}
