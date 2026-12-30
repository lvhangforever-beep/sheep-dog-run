/* =========================================================
 * 牧场互动 · p5.js 版
 * 黑脸小羊 / 分散走动 / 撒草喂食 / 牧羊犬驱赶
 * 纯 p5.js 全局模式写法，可直接放进 Processing 的 p5.js Mode 运行
 * ========================================================= */

let sheep = [];
let flowers = [];
let clouds = [];
let grassBlobs = [];
let particles = [];

let mode = 0;                 // 0 观赏  1 撒草  2 牧羊犬
let totalFeedCount = 0;
let fullSheepCount = 0;

let bgLayer = null;
let scl = 1;                  // 全局尺寸系数
let uiButtons = [];
let dogPos;
let lastPlaceTime = -9999;

const SHEEP_COUNT = 7;
const MAX_BLOBS = 5;
const MAX_EAT = 12;

// ---------------------------------------------------------
// 基础
// ---------------------------------------------------------
function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(Math.min(2, displayDensity()));
  smooth();
  noStroke();
  noCursor();
  textFont('system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", Arial, sans-serif');

  computeScale();
  rebuildBackground();
  initSheep();
  initFlowers();
  initClouds();

  dogPos = createVector(width * 0.5, height * 0.5);
}

function draw() {
  if (bgLayer) image(bgLayer, 0, 0);

  for (const c of clouds) {
    c.update();
    c.display();
  }

  for (const f of flowers) {
    f.update(mouseX, mouseY);
    f.display();
  }

  updateDog();
  drawGrassBlobs();

  fullSheepCount = 0;
  for (const s of sheep) {
    s.update();
    s.display();
    if (s.full) fullSheepCount++;
  }

  updateParticles();
  drawUI();
  drawPointer();
}

// ---------------------------------------------------------
// 尺寸与背景
// ---------------------------------------------------------
function computeScale() {
  scl = constrain(Math.min(width / 1000, height / 750), 0.62, 1.5);
}

function slopeY(x) {
  const t = width > 0 ? x / width : 0;
  return height * 0.40 + t * height * 0.19 + Math.sin(t * 8.2) * height * 0.024;
}

function pseudoRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rebuildBackground() {
  if (bgLayer) bgLayer.remove();
  bgLayer = createGraphics(width, height);
  bgLayer.pixelDensity(1);
  bgLayer.noStroke();

  // 天空
  const skyTop = color(146, 206, 238);
  const skyBottom = color(230, 247, 253);
  const skyH = height * 0.62;
  for (let y = 0; y < skyH; y += 2) {
    const t = y / skyH;
    bgLayer.stroke(lerpColor(skyTop, skyBottom, t));
    bgLayer.strokeWeight(2);
    bgLayer.line(0, y, width, y);
  }
  bgLayer.noStroke();

  // 太阳
  const sunX = width * 0.82;
  const sunY = height * 0.13;
  for (let i = 5; i >= 1; i--) {
    bgLayer.fill(255, 250, 215, 12);
    bgLayer.ellipse(sunX, sunY, 70 * scl * i, 70 * scl * i);
  }
  bgLayer.fill(255, 252, 232, 235);
  bgLayer.ellipse(sunX, sunY, 76 * scl, 76 * scl);

  drawHills(bgLayer);

  // 草坡
  const light = color(174, 216, 68);
  const dark = color(56, 126, 40);
  for (let x = 0; x < width; x += 4) {
    const top = slopeY(x);
    for (let y = top; y < height; y += 4) {
      const t = (y - top) / Math.max(1, height - top);
      bgLayer.stroke(lerpColor(light, dark, constrain(t * 1.12, 0, 1)));
      bgLayer.strokeWeight(4.5);
      bgLayer.line(x, y, x + 4, y);
    }
  }
  bgLayer.noStroke();

  // 草纹理
  const rnd = pseudoRandom(20241230);
  const dotCount = Math.floor(9000 * (width * height) / (1000 * 750));
  for (let i = 0; i < dotCount; i++) {
    const x = rnd() * width;
    const top = slopeY(x);
    const y = top + rnd() * (height - top);
    const depth = (y - top) / Math.max(1, height - top);
    if (rnd() < depth * 0.45) continue;
    bgLayer.fill(58 + rnd() * 40, 138 + rnd() * 72, 38 + rnd() * 34, 40 + rnd() * 70);
    const s = (1.3 + rnd() * 1.9) * scl;
    bgLayer.ellipse(x, y, s, s * (0.7 + rnd() * 0.6));
  }

  // 草丛
  const tuftRnd = pseudoRandom(5511);
  for (let i = 0; i < 170; i++) {
    const x = tuftRnd() * width;
    const top = slopeY(x);
    const y = top + 10 + tuftRnd() * Math.max(1, height - top - 16);
    if (y > height - 6) continue;
    drawTuft(bgLayer, x, y, (0.7 + tuftRnd() * 0.7) * scl, tuftRnd);
  }

  // 草地小碎花
  const tinyRnd = pseudoRandom(7788);
  for (let i = 0; i < 28; i++) {
    const x = 20 + tinyRnd() * (width - 40);
    const top = slopeY(x);
    const y = top + 24 + tinyRnd() * Math.max(1, height - top - 44);
    if (y > height - 16) continue;
    drawTinyFlower(bgLayer, x, y, scl);
  }
}

function drawHills(g) {
  g.noStroke();
  for (let layer = 0; layer < 2; layer++) {
    g.fill(layer === 0 ? color(178, 216, 200, 165) : color(142, 198, 152, 175));
    g.beginShape();
    g.vertex(0, height);
    for (let x = 0; x <= width; x += 12) {
      const y = height * (0.34 + layer * 0.05)
        - Math.sin((x / width) * 3.1 + layer * 1.7) * height * 0.045
        - Math.sin((x / width) * 8.4 + layer) * height * 0.018;
      g.vertex(x, y);
    }
    g.vertex(width, height);
    g.endShape(CLOSE);
  }
}

function drawTuft(g, x, y, s, rnd) {
  g.push();
  g.translate(x, y);
  g.scale(s);
  g.stroke(58, 118, 46, 200);
  g.strokeWeight(2.2);
  g.noFill();
  for (let i = 0; i < 4; i++) {
    const ang = map(i, 0, 3, -0.7, 0.7);
    const len = 10 + (rnd ? rnd() : 0.5) * 8;
    g.line(0, 0, Math.sin(ang) * len, -Math.cos(ang) * len);
  }
  g.pop();
  g.noStroke();
}

function drawTinyFlower(g, x, y, s) {
  g.push();
  g.translate(x, y);
  g.scale(s);
  g.noStroke();
  g.fill(250, 242, 184, 215);
  for (let i = 0; i < 5; i++) {
    g.rotate(TWO_PI / 5);
    g.ellipse(5, 0, 7, 5);
  }
  g.fill(255, 200, 90);
  g.ellipse(0, 0, 5, 5);
  g.pop();
}

// ---------------------------------------------------------
// 小羊
// ---------------------------------------------------------
function initSheep() {
  sheep = [];
  const narrow = width < 620;
  const cols = narrow ? 3 : 4;
  const rows = narrow ? 3 : 2;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push([c, r]);
  }
  shuffle(cells, true);

  for (let i = 0; i < SHEEP_COUNT; i++) {
    const cell = cells[i % cells.length];
    const cw = width / cols;
    const cx = (cell[0] + 0.5) * cw + random(-cw * 0.16, cw * 0.16);
    const topY = slopeY(cx) + 74 * scl;
    const bottomY = height - 86 * scl;
    const cy = lerp(topY, Math.max(topY + 20, bottomY), (cell[1] + 0.5) / rows) + random(-12, 12);
    const s = new Sheep(constrain(cx, 62, width - 62), constrain(cy, topY, Math.max(topY + 20, bottomY)));
    s.pickTarget();
    sheep.push(s);
  }
}

class Sheep {
  constructor(x, y) {
    this.pos = createVector(x, y);
    this.vel = createVector(0, 0);
    this.heading = random(TWO_PI);
    this.facing = 1;
    this.baseScale = random(0.72, 0.9);
    this.growth = 0;
    this.walkPhase = random(TWO_PI);
    this.chewPhase = random(TWO_PI);
    this.bodyBob = random(TWO_PI);
    this.headTilt = 0;
    this.eatCount = 0;
    this.full = false;
    this.fullTimer = 0;
    this.mehTimer = 0;
    this.flash = 0;
    this.eatCooldown = 0;
    this.digestCooldown = 0;
    this.target = null;
    this.waitTimer = 0;
    this.fleeing = false;
  }

  get size() {
    return this.baseScale * (1 + this.growth * 0.55);
  }

  pickTarget() {
    let best = null;
    let bestScore = -1;
    const range = Math.min(560, Math.max(width * 0.45, 260));
    for (let k = 0; k < 26; k++) {
      let x = this.pos.x + random(-range, range);
      x = constrain(x, 62, width - 62);
      const topY = slopeY(x) + 70;
      const botY = Math.max(topY + 40, height - 90);
      let y = this.pos.y + random(-260, 260);
      y = constrain(y, topY, botY);

      let dmin = 1e9;
      for (const o of sheep) {
        if (o === this) continue;
        dmin = Math.min(dmin, dist(x, y, o.pos.x, o.pos.y));
      }
      if (dmin === 1e9) dmin = 600;
      const score = Math.min(dmin, 250) * 1.4 + random(-45, 45);
      if (score > bestScore) {
        bestScore = score;
        best = createVector(x, y);
      }
    }
    this.target = best;
    this.waitTimer = random(55, 165);
  }

  update() {
    const bodyR = 48 * this.size * scl;
    let desired = createVector(0, 0);
    let speed = 0;
    this.fleeing = false;

    // 牧羊犬驱赶
    if (mode === 2 && mouseIsPressed) {
      const d = dist(mouseX, mouseY - 42 * scl, this.pos.x, this.pos.y);
      const r = 210 * scl * (0.8 + this.size * 0.3);
      if (d < r) {
        this.fleeing = true;
        this.mehTimer = 18;
        let away = p5.Vector.sub(this.pos, createVector(mouseX, mouseY - 42 * scl));
        if (away.magSq() < 1) away.set(random(-1, 1), random(-1, 1));
        away.normalize().mult(2.5);
        desired = away;
        speed = 2.5;

        if (this.digestCooldown <= 0) {
          if (this.eatCount > 0) {
            this.eatCount--;
            this.growth = Math.max(0, this.growth - 0.05);
            if (this.eatCount < MAX_EAT) this.full = false;
            spawnParticles(this.pos.x, this.pos.y - 60 * this.size * scl, color(120, 200, 240), 5);
          }
          this.digestCooldown = 24;
        }
      }
    }

    let eating = false;
    if (!this.fleeing) {
      // 找最近的草堆
      let blob = null;
      let bd = 1e9;
      for (const b of grassBlobs) {
        const d = dist(b.x, b.y, this.pos.x, this.pos.y);
        if (d < bd) {
          bd = d;
          blob = b;
        }
      }

      if (blob && !this.full && bd < 330 * scl) {
        const nearR = (44 + 26 * this.size) * scl;
        if (bd < nearR && blob.bites > 0) {
          eating = true;
          this.eat(blob);
          desired = createVector(0, 0);
          speed = 0;
        } else {
          const dir = p5.Vector.sub(createVector(blob.x, blob.y), this.pos);
          desired = dir.normalize().mult(1.15);
          speed = 1.15;
        }
      } else {
        if (!this.target) this.pickTarget();
        const d = dist(this.pos.x, this.pos.y, this.target.x, this.target.y);
        if (d < 46 * scl) {
          this.waitTimer--;
          if (this.waitTimer <= 0) this.pickTarget();
        } else {
          desired = p5.Vector.sub(this.target, this.pos).normalize().mult(0.85);
          speed = 0.85;
        }
      }
    }

    // 羊与羊互斥：给一个推力，位置修正交给 resolveOverlap
    let sep = createVector(0, 0);
    for (const o of sheep) {
      if (o === this) continue;
      let dx = this.pos.x - o.pos.x;
      let dy = this.pos.y - o.pos.y;
      let d = Math.sqrt(dx * dx + dy * dy);
      const minD = 46 * (this.size + o.size) * scl;
      if (d < minD) {
        if (d < 0.01) {
          dx = random(-1, 1);
          dy = random(-1, 1);
          d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
        }
        const f = (minD - d) / minD;
        sep.add(createVector(dx / d, dy / d).mult(f * 1.7));
      }
    }
    desired.add(sep);
    speed = Math.max(speed, Math.min(1.6, sep.mag() * 1.2));

    if (desired.magSq() > 0.0001) desired.setMag(speed);
    this.vel.lerp(desired, 0.11);
    if (this.vel.magSq() > 6.25) this.vel.setMag(2.5);

    this.pos.add(this.vel);

    if (this.vel.mag() > 0.08) {
      const targetHeading = Math.atan2(this.vel.y, this.vel.x);
      this.heading = lerpAngle(this.heading, targetHeading, 0.14);
    }
    this.facing = Math.cos(this.heading) >= 0 ? 1 : -1;

    // 边界先收一次，互斥修正后再收一次，避免推挤把羊挤出草坡
    this.clampToField();
    this.resolveOverlap();
    this.resolveOverlap();
    this.clampToField();

    // 动画状态
    const moving = this.vel.mag() > 0.12;
    this.walkPhase += moving ? (this.fleeing ? 0.42 : 0.16) : 0.03;
    this.bodyBob += moving ? 0.12 : 0.05;

    let tiltTarget = 0;
    if (eating) tiltTarget = 0.55;
    else if (this.fleeing) tiltTarget = -0.18;
    this.headTilt = lerp(this.headTilt, tiltTarget, 0.18);

    this.chewPhase += eating ? 0.34 : (this.fleeing ? 0.12 : 0.07);

    if (this.eatCooldown > 0) this.eatCooldown--;
    if (this.digestCooldown > 0) this.digestCooldown--;
    if (this.flash > 0) this.flash -= 0.04;
    if (this.mehTimer > 0) this.mehTimer--;
    if (this.fullTimer > 0) this.fullTimer--;
  }

  clampToField() {
    const halfW = 48 * this.size * scl + 4;
    if (this.pos.x < halfW) {
      this.pos.x = halfW;
      this.vel.x = Math.abs(this.vel.x) * 0.35;
      this.target = null;
    }
    if (this.pos.x > width - halfW) {
      this.pos.x = width - halfW;
      this.vel.x = -Math.abs(this.vel.x) * 0.35;
      this.target = null;
    }
    const topLimit = slopeY(this.pos.x) + 50 * this.size * scl + 24;
    const bottomLimit = height - 42 * this.size * scl - 14;
    const lo = Math.min(topLimit, bottomLimit - 10);
    const hi = Math.max(bottomLimit, lo + 10);
    if (this.pos.y < lo) {
      this.pos.y = lo;
      this.vel.y = Math.abs(this.vel.y) * 0.35;
      this.target = null;
    }
    if (this.pos.y > hi) {
      this.pos.y = hi;
      this.vel.y = -Math.abs(this.vel.y) * 0.35;
      this.target = null;
    }
  }

  resolveOverlap() {
    for (const o of sheep) {
      if (o === this) continue;
      let dx = this.pos.x - o.pos.x;
      let dy = this.pos.y - o.pos.y;
      let d = Math.sqrt(dx * dx + dy * dy);
      const minD = 46 * (this.size + o.size) * scl;
      if (d < minD) {
        if (d < 0.01) {
          dx = random(-1, 1);
          dy = random(-1, 1);
          d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
        }
        const push = (minD - d) * 0.52;
        this.pos.x += (dx / d) * push;
        this.pos.y += (dy / d) * push;
      }
    }
  }

  eat(blob) {
    if (this.eatCooldown > 0 || this.full) return;
    this.eatCooldown = 15;
    this.eatCount = Math.min(MAX_EAT, this.eatCount + 1);
    this.growth = Math.min(0.72, this.growth + 0.055);
    this.flash = 1;
    totalFeedCount++;
    blob.bites--;
    blob.life -= 0.05;
    spawnParticles(blob.x, blob.y - 6, color(255, 214, 102), 3);
    if (this.eatCount >= MAX_EAT) {
      this.full = true;
      this.fullTimer = 95;
    }
  }

  display() {
    const s = this.size * scl;
    const bob = Math.sin(this.bodyBob) * 1.6 * scl;

    // 影子
    push();
    noStroke();
    fill(52, 84, 42, 70);
    ellipse(this.pos.x, this.pos.y + 46 * s, 94 * s, 17 * s);
    pop();

    push();
    translate(this.pos.x, this.pos.y + bob);
    scale(this.facing, 1);

    // 腿
    const swing = Math.sin(this.walkPhase) * (this.fleeing ? 13 : 3) * s;
    stroke(28);
    strokeWeight(7.4 * s);
    strokeCap(ROUND);
    line(-24 * s, 20 * s, -24 * s + swing, 43 * s);
    line(24 * s, 20 * s, 24 * s - swing, 43 * s);
    line(-9 * s, 24 * s, -9 * s - swing, 47 * s);
    line(11 * s, 24 * s, 11 * s + swing, 47 * s);
    noStroke();

    // 羊毛身体
    fill(246, 242, 232);
    ellipse(-30 * s, -2 * s, 44 * s, 44 * s);
    ellipse(-10 * s, -16 * s, 48 * s, 48 * s);
    ellipse(12 * s, -13 * s, 45 * s, 45 * s);
    ellipse(29 * s, 1 * s, 42 * s, 42 * s);
    ellipse(-24 * s, 15 * s, 40 * s, 40 * s);
    ellipse(0 * s, 17 * s, 46 * s, 42 * s);
    ellipse(2 * s, -1 * s, 60 * s, 54 * s);

    // 羊毛卷纹（固定位置，不逐帧随机）
    stroke(216, 208, 192);
    strokeWeight(1.6 * s);
    noFill();
    const curls = [[-20, -12], [-4, -22], [12, -14], [-8, 6], [8, 10], [22, -4]];
    for (const c of curls) {
      arc(c[0] * s, c[1] * s, 12 * s, 12 * s, 0, PI);
    }
    noStroke();

    // 黑脸脑袋
    push();
    translate(39 * s, -7 * s);
    rotate(this.headTilt);

    // 耳朵
    fill(38);
    ellipse(-15 * s, -15 * s, 20 * s, 12 * s);
    ellipse(15 * s, -15 * s, 18 * s, 12 * s);

    // 脸
    fill(44, 40, 42);
    ellipse(0, 0, 42 * s, 47 * s);

    // 眼睛
    fill(255);
    ellipse(-7.5 * s, -7 * s, 8.6 * s, 9.6 * s);
    ellipse(7.5 * s, -7 * s, 8.6 * s, 9.6 * s);
    fill(18);
    ellipse(-7.5 * s, -7 * s, 4 * s, 4.6 * s);
    ellipse(7.5 * s, -7 * s, 4 * s, 4.6 * s);

    // 嘴
    const mouthH = this.fleeing ? 8 * s : Math.max(3 * s, (4 + Math.sin(this.chewPhase) * 2.6) * s);
    fill(250, 240, 222);
    ellipse(0, 12 * s, 8.5 * s, mouthH);
    fill(80, 60, 55);
    ellipse(0, 13 * s + mouthH * 0.2, 3.4 * s, 2.4 * s);

    // 脸颊红晕（吃草时）
    if (this.flash > 0) {
      noStroke();
      fill(240, 150, 150, 120 * this.flash);
      ellipse(-12 * s, 6 * s, 10 * s, 7 * s);
      ellipse(12 * s, 6 * s, 10 * s, 7 * s);
    }
    pop();

    // 吃草冒出的星星
    if (this.flash > 0) {
      push();
      translate(30 * s, -52 * s);
      noStroke();
      fill(255, 228, 90, this.flash * 240);
      for (let i = 0; i < 5; i++) {
        const a = map(i, 0, 5, 0, TWO_PI);
        ellipse(Math.cos(a) * 15 * s, Math.sin(a) * 15 * s, 5 * s, 5 * s);
      }
      pop();
    }

    pop();

    // 头顶数字
    noStroke();
    fill(20, 40, 20, 165);
    textAlign(CENTER, BASELINE);
    textSize(Math.max(11, 13 * scl));
    textStyle(BOLD);
    text(this.eatCount + (this.full ? " ✓" : ""), this.pos.x, this.pos.y - 64 * s);
    textStyle(NORMAL);
    textAlign(LEFT, BASELINE);

    // 气泡
    if (this.fullTimer > 0 || this.mehTimer > 0) {
      const isMeh = this.mehTimer > 0;
      const label = isMeh ? "咩~!" : "吃饱了~";
      const by = this.pos.y - (isMeh ? 84 : 78) * s;
      push();
      textSize(Math.max(12, 13.5 * scl));
      const bw = textWidth(label) + 22 * scl;
      const bh = 27 * scl;
      noStroke();
      fill(255, 252, 235, 238);
      stroke(isMeh ? color(60) : color(150, 110, 25));
      strokeWeight(1.4 * scl);
      rect(this.pos.x - bw / 2, by - bh / 2, bw, bh, 9 * scl);
      noStroke();
      fill(255, 252, 235, 238);
      triangle(this.pos.x - 6 * scl, by + bh / 2 - 1, this.pos.x + 5 * scl, by + bh / 2 - 1, this.pos.x - 8 * scl, by + bh / 2 + 8 * scl);
      fill(isMeh ? color(30) : color(110, 78, 12));
      textAlign(CENTER, CENTER);
      text(label, this.pos.x, by);
      textAlign(LEFT, BASELINE);
      pop();
    }
  }
}

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > PI) diff -= TWO_PI;
  while (diff < -PI) diff += TWO_PI;
  return a + diff * t;
}

// ---------------------------------------------------------
// 草堆与粒子
// ---------------------------------------------------------
function drawGrassBlobs() {
  for (let i = grassBlobs.length - 1; i >= 0; i--) {
    const b = grassBlobs[i];
    b.life -= 0.0018;
    if (b.life <= 0 || b.bites <= 0) {
      grassBlobs.splice(i, 1);
      continue;
    }
    push();
    translate(b.x, b.y);
    const dry = 1 - b.life;
    const fresh = color(88, 172, 62);
    const withered = color(188, 166, 76);
    const c = lerpColor(fresh, withered, constrain(dry, 0, 1));
    noStroke();
    fill(40, 90, 30, 60);
    ellipse(0, 3, 46, 10);
    stroke(red(c) * 0.75, green(c) * 0.85, blue(c) * 0.7);
    strokeWeight(2.6 * scl);
    strokeCap(ROUND);
    for (let k = 0; k < 7; k++) {
      const a = map(k, 0, 6, -0.85, 0.85);
      const len = (16 + (k % 3) * 6) * scl;
      line(0, 0, Math.sin(a) * len, -Math.cos(a) * len);
    }
    noStroke();
    fill(red(c) + 24, green(c) + 16, blue(c) + 10);
    ellipse(-8 * scl, -10 * scl, 6 * scl, 14 * scl);
    ellipse(9 * scl, -12 * scl, 6 * scl, 13 * scl);
    pop();
  }
}

function placeBlob(x, y) {
  if (mode !== 1) return;
  if (y < slopeY(x) + 12) return;
  if (y > height - 8) return;
  if (millis() - lastPlaceTime < 140) return;
  lastPlaceTime = millis();

  if (grassBlobs.length >= MAX_BLOBS) grassBlobs.shift();
  grassBlobs.push({ x, y, life: 1, bites: 6 });
  spawnParticles(x, y - 8, color(140, 220, 110), 5);
}

function spawnParticles(x, y, col, n) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: random(-0.8, 0.8),
      vy: random(-1.6, -0.6),
      life: 1,
      size: random(3, 6),
      col
    });
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.01;
    p.life -= 0.022;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    push();
    noStroke();
    fill(red(p.col), green(p.col), blue(p.col), 220 * p.life);
    ellipse(p.x, p.y, p.size * p.life * scl, p.size * p.life * scl);
    pop();
  }
}

// ---------------------------------------------------------
// 花朵
// ---------------------------------------------------------
function initFlowers() {
  flowers = [];
  const xs = [0.08, 0.2, 0.33, 0.47, 0.6, 0.72, 0.85, 0.27, 0.53, 0.68];
  for (const fx of xs) {
    const x = fx * width + random(-14, 14);
    const y = slopeY(x) + random(55, 250) * scl;
    flowers.push(new Flower(x, constrain(y, slopeY(x) + 40, height - 50), random(0.42, 0.66) * scl));
  }
}

class Flower {
  constructor(x, y, scaleF) {
    this.x = x;
    this.y = y;
    this.scaleF = scaleF;
    this.open = 0.12;
    this.senseRadius = 220 * scl;
  }

  update(mx, my) {
    const d = dist(mx, my, this.x, this.y);
    let target = map(d, 0, this.senseRadius, 1, 0);
    target = constrain(target, 0, 1);
    target = lerp(0.34, 1, target);
    this.open += (target - this.open) * 0.08;
  }

  display() {
    push();
    translate(this.x, this.y);
    scale(this.scaleF);

    // 茎与叶
    stroke(52, 150, 48);
    strokeWeight(18);
    strokeCap(ROUND);
    line(0, 18, 0, 122);
    noStroke();
    fill(52, 150, 48);
    push();
    translate(0, 74);
    rotate(-0.6 - this.open * 0.15);
    ellipse(-34, 0, 78, 34);
    pop();
    push();
    translate(0, 98);
    rotate(0.55 + this.open * 0.15);
    ellipse(34, 0, 78, 34);
    pop();

    // 四瓣花
    const spread = map(this.open, 0, 1, 0.12, 1);
    for (let i = 0; i < 4; i++) {
      push();
      rotate(-PI / 2 + map(i, 0, 4, 0, TWO_PI));
      translate(map(this.open, 0, 1, 14, 46) * spread, 0);
      const pw = map(this.open, 0, 1, 30, 72);
      const ph = map(this.open, 0, 1, 38, 86);
      fill(250, 212, 36);
      ellipse(0, 0, pw + 8, ph + 8);
      fill(24, 158, 238);
      ellipse(0, 0, pw, ph);
      fill(242, 164, 204);
      ellipse(0, 0, pw * 0.55, ph * 0.55);
      fill(252, 224, 88);
      ellipse(0, -ph * 0.15, pw * 0.18, ph * 0.18);
      pop();
    }
    const core = map(this.open, 0, 1, 22, 40);
    fill(250, 212, 36);
    noStroke();
    ellipse(0, 0, core, core);
    fill(255);
    for (let i = 0; i < 6; i++) {
      const a = map(i, 0, 6, 0, TWO_PI);
      ellipse(Math.cos(a) * core * 0.22, Math.sin(a) * core * 0.22, core * 0.12, core * 0.12);
    }
    pop();
  }
}

// ---------------------------------------------------------
// 云
// ---------------------------------------------------------
function initClouds() {
  clouds = [];
  for (let i = 0; i < 10; i++) {
    clouds.push(new Cloud(
      random(width),
      random(30, height * 0.3),
      random(0.55, 1.25) * scl,
      random(0.14, 0.4)
    ));
  }
}

class Cloud {
  constructor(x, y, s, speed) {
    this.x = x;
    this.y = y;
    this.s = s;
    this.speed = speed;
  }

  update() {
    this.x += this.speed;
    const cloudW = 230 * this.s;
    if (this.x > width + cloudW) {
      this.x = -cloudW;
      this.y = random(30, height * 0.3);
    }
  }

  display() {
    push();
    translate(this.x, this.y);
    scale(this.s);
    noStroke();
    fill(255, 255, 255, 215);
    ellipse(-40, 10, 70, 45);
    ellipse(-10, -6, 86, 60);
    ellipse(30, 0, 92, 65);
    ellipse(66, 12, 70, 45);
    ellipse(10, 18, 100, 40);
    fill(255, 255, 255, 165);
    ellipse(0, 22, 122, 36);
    pop();
  }
}

// ---------------------------------------------------------
// 牧羊犬与指针
// ---------------------------------------------------------
function updateDog() {
  if (mode === 2 && mouseIsPressed) {
    dogPos.set(mouseX, mouseY - 42 * scl);
  }
}

function drawPointer() {
  if (mode === 2 && mouseIsPressed) {
    drawDog(dogPos.x, dogPos.y);
  } else if (mode === 1) {
    drawGrassCursor(mouseX, mouseY);
  } else if (mode === 0) {
    push();
    translate(mouseX, mouseY);
    noStroke();
    fill(255, 255, 255, 220);
    ellipse(0, 0, 13, 13);
    fill(45);
    ellipse(0, 0, 5.4, 5.4);
    pop();
  }
}

function drawDog(x, y) {
  push();
  translate(x, y);
  scale(0.92 * scl);
  noStroke();

  // 影子
  fill(70, 60, 35, 60);
  ellipse(0, 36, 96, 15);

  // 尾巴
  push();
  translate(-40, -4);
  rotate(Math.sin(frameCount * 0.25) * 0.35);
  stroke(206, 180, 128);
  strokeWeight(9);
  strokeCap(ROUND);
  line(0, 0, -22, -14);
  pop();
  noStroke();

  // 身体与腿
  fill(228, 204, 158);
  ellipse(-8, 4, 74, 46);
  stroke(212, 188, 142);
  strokeWeight(8);
  strokeCap(ROUND);
  const legSwing = Math.sin(frameCount * 0.35) * 4;
  line(-26, 20, -26 + legSwing, 36);
  line(6, 20, 6 - legSwing, 36);
  noStroke();

  // 头
  fill(238, 216, 170);
  ellipse(28, -8, 46, 42);
  // 耳朵
  fill(162, 122, 82);
  ellipse(14, -27, 16, 22);
  ellipse(43, -27, 16, 22);
  // 口鼻
  fill(250, 242, 222);
  ellipse(46, -1, 22, 18);
  fill(55, 42, 34);
  ellipse(55, -3, 9, 7);
  // 眼睛
  fill(35);
  ellipse(29, -12, 5, 6);
  ellipse(42, -12, 5, 6);
  pop();
}

function drawGrassCursor(mx, my) {
  push();
  translate(mx, my);
  stroke(46, 132, 42);
  strokeWeight(3 * scl);
  strokeCap(ROUND);
  for (let i = 0; i < 5; i++) {
    const ang = map(i, 0, 4, -0.55, 0.55);
    const len = (20 + (i % 2) * 6) * scl;
    line(0, 8 * scl, Math.sin(ang) * len, (8 - Math.cos(ang) * len / scl * 1) * scl);
  }
  noStroke();
  fill(126, 204, 66);
  ellipse(-8 * scl, -4 * scl, 7 * scl, 14 * scl);
  ellipse(8 * scl, -5 * scl, 7 * scl, 14 * scl);
  ellipse(0, -8 * scl, 6 * scl, 16 * scl);
  pop();
}

// ---------------------------------------------------------
// 界面
// ---------------------------------------------------------
function uiUnit() {
  return Math.max(0.86, scl);
}

function layoutButtons() {
  const u = uiUnit();
  const bw = 108 * u;
  const bh = 46 * u;
  const gap = 10 * u;
  const total = bw * 3 + gap * 2;
  const x0 = width / 2 - total / 2;
  const y0 = height - bh - 18 * u;
  const labels = ["观赏", "撒草", "牧羊犬"];
  uiButtons = [];
  for (let i = 0; i < 3; i++) {
    uiButtons.push({ x: x0 + i * (bw + gap), y: y0, w: bw, h: bh, label: labels[i], value: i });
  }
}

function drawUI() {
  layoutButtons();
  const u = uiUnit();

  // 顶部提示条
  const barH = 44 * u;
  noStroke();
  fill(12, 32, 20, 135);
  rect(0, 0, width, barH);
  fill(255);
  textAlign(LEFT, CENTER);
  textSize(13.5 * u);
  const longHint = "点下方按钮切换模式 · 撒草：点草地放草 · 牧羊犬：按住拖动 · 键盘 1 / 2 / 0 也可切换";
  const shortHint = "点下方按钮切换模式 · 键盘 1 / 2 / 0 同样有效";
  text(width > 760 ? longHint : shortHint, 14 * u, barH / 2 + 1);

  // 信息面板
  const pw = 214 * u;
  const ph = 86 * u;
  const px = 14 * u;
  const py = barH + 14 * u;
  fill(10, 28, 18, 140);
  rect(px, py, pw, ph, 10 * u);
  fill(255);
  textAlign(LEFT, TOP);
  textSize(13 * u);
  const lh = 22 * u;
  text("喂食总次数：" + totalFeedCount, px + 14 * u, py + 13 * u);
  text("已吃饱小羊：" + fullSheepCount + " / " + sheep.length, px + 14 * u, py + 13 * u + lh);
  const modeName = mode === 0 ? "观赏" : mode === 1 ? "撒草" : "牧羊犬";
  text("当前模式：" + modeName, px + 14 * u, py + 13 * u + lh * 2);

  // 底部按钮
  for (const b of uiButtons) {
    const active = b.value === mode;
    noStroke();
    fill(0, 0, 0, 55);
    rect(b.x + 2 * u, b.y + 3 * u, b.w, b.h, 12 * u);
    fill(active ? color(255, 255, 255, 246) : color(16, 44, 28, 190));
    rect(b.x, b.y, b.w, b.h, 12 * u);
    if (active) {
      noFill();
      stroke(96, 180, 92);
      strokeWeight(3 * u);
      rect(b.x, b.y, b.w, b.h, 12 * u);
      noStroke();
    }
    fill(active ? color(28, 74, 38) : color(255));
    textAlign(CENTER, CENTER);
    textSize(16 * u);
    textStyle(active ? BOLD : NORMAL);
    text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    textStyle(NORMAL);
  }
  textAlign(LEFT, BASELINE);
}

function hitButton(x, y) {
  for (const b of uiButtons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      mode = b.value;
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------
// 交互
// ---------------------------------------------------------
function mousePressed() {
  if (hitButton(mouseX, mouseY)) return;
  if (mode === 1) placeBlob(mouseX, mouseY);
}

function keyPressed() {
  if (key === "1") mode = 1;
  else if (key === "2") mode = 2;
  else if (key === "0" || key === " ") mode = 0;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  computeScale();
  rebuildBackground();
  layoutButtons();

  for (const f of flowers) {
    f.x = constrain(f.x, 30, width - 30);
    f.y = constrain(f.y, slopeY(f.x) + 36, height - 30);
    f.scaleF = constrain(f.scaleF, 0.4 * scl, 1.2 * scl);
  }

  for (const s of sheep) {
    const r = 50 * s.size * scl;
    s.pos.x = constrain(s.pos.x, r, width - r);
    s.pos.y = constrain(s.pos.y, slopeY(s.pos.x) + r, height - r);
    s.target = null;
  }
}
