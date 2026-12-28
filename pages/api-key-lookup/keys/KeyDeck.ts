import {
  advance,
  depthAt,
  follow,
  leanOf,
  LOOK,
  nearest,
  poseOf,
  REST,
  RIFFLE,
  riffleGap,
  SWAY,
  turnBack,
  turnByPull,
  tugOf,
  turnsAt,
  viewAt,
  type Pose,
  type Spring,
  type Tag,
  type View,
} from "./deckMotion";

const mod = (value: number, size: number) => ((value % size) + size) % size;
/** 手指动了这么远才算在拖，之前当作点。 */
const SLOP = 6;
/** 横向滚轮（触控板两指左右划）每滚这么远翻一张。 */
const NOTCH = 100;
const CONTROLS = "button, a, input, select, textarea, [role='menuitem']";

interface Press {
  pointer: number;
  x: number;
  y: number;
  /** 顺着哪个方向在拖；还没拖起来是 null。 */
  along: "x" | "y" | null;
  /** 捏的地方离孔那条横线多远。 */
  arm: number;
  width: number;
  height: number;
  /** 最近的速度，像素每毫秒，往右、往下为正。 */
  speed: number;
  last: { to: number; at: number };
}

/** 牌子跟着手指走时的力臂。横着划和掀的方向不一致，按小半张牌宽折算。 */
const gripOf = (press: Press) => (press.along === "y" ? press.arm : press.width * 0.45);
const sizeOf = (press: Press) => (press.along === "y" ? press.height : press.width);

/** 翻动的轴：过环心，右边抬高一点，所以是从右下角先掀起来，和捏着一角翻是一个样子。 */
const AXIS = "1, -0.07, 0";

/**
 * 所有变换都绕着孔做，眼睛也正对着孔，所以整摞怎么转、牌子怎么翻，孔都留在原处，环一直扣得住。
 * --eye 是眼睛离得多远，--fan 是往两边散开的幅度，--splay 是往后退的幅度，窄屏上都收着点（key-deck.css）。
 */
const transformOf = ({ tilt, angle, away, dip, length }: Pose, view: string): string => {
  const back =
    away === 0 && dip === 0
      ? ""
      : ` rotateY(calc(var(--splay) * ${away.toFixed(2)}deg)) rotateX(calc(var(--splay) * ${(-dip).toFixed(2)}deg))`;
  const fan = tilt === 0 ? "" : ` rotate(calc(var(--fan) * ${tilt.toFixed(3)}deg))`;
  const turn =
    angle === 0 ? "" : ` rotate3d(${AXIS}, ${angle.toFixed(2)}deg) scaleY(${length.toFixed(3)})`;
  return `${view}${back}${fan}${turn}`;
};

/**
 * 叠起来的一摞 Key 牌：听手势，按 deckMotion 算每一帧，直接写到每张牌的样式上。翻一张只动几张牌的
 * 变换，不经过 React，牌子里的内容一次都不重画。
 */
export class KeyDeck {
  private list: HTMLElement | null = null;
  private nodes = new Map<string, HTMLElement>();
  private tags = new Map<string, Tag>();
  private ids: readonly string[] = [];
  /** 现在最上面是第几张、要翻到第几张。都不绕回来，见 deckMotion。 */
  private at = 0;
  private goal = 0;
  private nextStepAt = 0;
  private gap = 0;
  private frame = 0;
  private clock = 0;
  private press: Press | null = null;
  private pull = 0;
  private swallowClick = false;
  private wheel = { sum: 0, at: 0 };
  /** 扣着整摞的那个环。 */
  private loop: HTMLElement | null = null;
  private sway: Spring = { at: 0, speed: 0 };
  /** 上一帧环扣被带歪了多少度。 */
  private tug = 0;
  /** 现在从哪个角度看，和要转到哪个角度。 */
  private pitch: Spring = { at: REST.pitch, speed: 0 };
  private yaw: Spring = { at: REST.yaw, speed: 0 };
  private look: View = REST;
  private listeners = new Set<() => void>();
  private quiet: () => boolean;
  private onTouch: () => void;

  /** quiet：系统要求减少动态效果。onTouch：手碰到了，还在播的收拢动画该让位。 */
  constructor(quiet: () => boolean, onTouch: () => void) {
    this.quiet = quiet;
    this.onTouch = onTouch;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  /** 要翻到的是第几张（从 0 起）。 */
  readonly front = (): number => (this.ids.length === 0 ? 0 : mod(this.goal, this.ids.length));

  /** 收起时接管这一排牌子；ids 变了（新建、删除、刷新后换了顺序）再叫一次。 */
  attach(list: HTMLElement, ids: readonly string[]) {
    const fresh = this.list !== list;
    if (fresh) {
      this.detach();
      this.list = list;
      this.listen(list, true);
    }
    const before = this.ids;
    const known = before[this.front()];
    const added = ids.filter((id) => !before.includes(id));
    this.nodes = new Map(
      [...list.querySelectorAll<HTMLElement>("[data-key-id]")].map((node) => [
        node.dataset.keyId ?? "",
        node,
      ]),
    );
    this.loop = list.querySelector<HTMLElement>(".dk-deck-loop");
    // 最上面那张还在就还是它；删掉了就轮到它后面那张。
    const same = ids.indexOf(known);
    this.at = same >= 0 ? same : Math.max(0, Math.min(this.front(), ids.length - 1));
    this.ids = ids;
    this.goal = this.at;
    this.pull = 0;
    this.press = null;
    this.sway = { at: 0, speed: 0 };
    const old = this.tags;
    this.tags = new Map(
      ids.map((id, place) => {
        const depth = depthAt(place, this.at, ids.length);
        const last = fresh ? undefined : old.get(id);
        return [
          id,
          {
            id,
            ...leanOf(place),
            turn: turnsAt(place, this.at, ids.length),
            turnSpeed: 0,
            depth: last?.depth ?? depth,
            depthSpeed: 0,
          },
        ];
      }),
    );
    for (const [id, node] of this.nodes)
      node.style.setProperty("--side", String(this.tags.get(id)?.side ?? 1));
    this.paint();
    this.mark();
    // 收着的时候新建了一把：翻到它。
    if (!fresh && before.length > 0 && added.length === 1) this.goTo(ids.indexOf(added[0]));
    else this.run();
  }

  /** 展开：把写在牌子上的东西都收走。 */
  detach() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.list) this.listen(this.list, false);
    this.list?.removeAttribute("data-dragging");
    for (const node of this.nodes.values()) {
      node.removeAttribute("data-front");
      node.removeAttribute("data-back");
      node.removeAttribute("data-air");
      node.removeAttribute("data-under");
      node.removeAttribute("data-shaded");
      for (const name of ["transform", "opacity", "visibility", "z-index", "--side"])
        node.style.removeProperty(name);
      node.querySelector(".dk-tag-card")?.removeAttribute("inert");
    }
    this.goal = this.at = this.front();
    this.list = this.loop = null;
    this.nodes.clear();
    this.press = null;
    this.look = REST;
    this.pitch = { at: REST.pitch, speed: 0 };
    this.yaw = { at: REST.yaw, speed: 0 };
  }

  /** 翻到第 index 张，走近的那边。 */
  goTo(index: number) {
    const count = this.ids.length;
    if (count < 2) return;
    this.aim(nearest(this.at, index, count));
  }

  /** 往后（正）或往前（负）翻几张。 */
  step(by: number) {
    if (this.ids.length < 2) return;
    const goal = this.goal + by;
    if (Math.abs(goal - this.at) <= RIFFLE) this.aim(goal);
  }

  private aim(goal: number) {
    this.onTouch();
    const count = this.ids.length;
    const steps = goal - this.at;
    if (Math.abs(steps) > RIFFLE || this.quiet()) {
      this.at = this.quiet() ? goal : goal - Math.sign(steps) * RIFFLE;
      this.ids.forEach((id, index) => {
        const tag = this.tags.get(id);
        if (!tag) return;
        tag.turn = turnsAt(index, this.at, count);
        tag.depth = depthAt(index, this.at, count);
        tag.turnSpeed = tag.depthSpeed = 0;
      });
    }
    this.goal = goal;
    this.gap = riffleGap(Math.abs(goal - this.at));
    this.nextStepAt = 0;
    this.mark();
    this.paint();
    this.run();
    for (const listener of this.listeners) listener();
  }

  /** 最上面那张能点能读，其余的整张不参与焦点和读屏；点它们就是翻过去。 */
  private mark() {
    const front = this.ids[this.front()];
    for (const [id, node] of this.nodes) {
      node.toggleAttribute("data-front", id === front);
      node.querySelector(".dk-tag-card")?.toggleAttribute("inert", id !== front);
    }
  }

  private run() {
    if (this.frame !== 0) return;
    this.clock = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.frame = 0;
    const count = this.ids.length;
    if (!this.list || count === 0) return;
    const seconds = Math.min(0.05, Math.max(0, now - this.clock) / 1000);
    this.clock = now;
    if (this.at !== this.goal && now >= this.nextStepAt && this.ready()) {
      this.at += Math.sign(this.goal - this.at);
      this.nextStepAt = now + this.gap;
    }
    const held = this.held();
    let moving = this.at !== this.goal;
    this.ids.forEach((id, index) => {
      const tag = this.tags.get(id);
      if (!tag) return;
      if (held && held.index === index) {
        tag.turn = held.turn;
        tag.turnSpeed = 0;
        return;
      }
      const depth = depthAt(index, this.at, count) + (held?.shift ?? 0);
      if (advance(tag, turnsAt(index, this.at, count), depth, count, seconds)) moving = true;
    });
    // 掀过去一张，整摞跟着往后让一下。
    if (follow(this.pitch, this.look.pitch + this.tug * 0.4, LOOK, seconds)) moving = true;
    if (follow(this.yaw, this.look.yaw, LOOK, seconds)) moving = true;
    this.tug = this.paint();
    if (follow(this.sway, this.tug, SWAY, seconds)) moving = true;
    this.loop?.style.setProperty("--sway", `${this.sway.at.toFixed(2)}deg`);
    if (moving) this.run();
  };

  /** 只有两三张时，刚翻走的那张马上又要翻：等它落稳，不然会凭空从底下跳到上面。 */
  private ready(): boolean {
    const count = this.ids.length;
    const index = mod(this.goal > this.at ? this.at : this.at - 1, count);
    const tag = this.tags.get(this.ids[index]);
    return !tag || Math.abs(tag.turn - turnsAt(index, this.at, count)) < 0.03;
  }

  /** 手里捏着的那张翻到哪了，其余的跟着让出或退回多少层。 */
  private held(): { index: number; turn: number; shift: number } | null {
    if (!this.press?.along || this.pull === 0) return null;
    const count = this.ids.length;
    if (this.pull < 0) {
      const index = mod(this.at, count);
      const part = turnByPull(-this.pull, gripOf(this.press));
      return {
        index,
        turn: turnsAt(index, this.at, count) + part,
        shift: -Math.min(1, part * 2.4),
      };
    }
    const index = mod(this.at - 1, count);
    const part = turnBack(this.pull, sizeOf(this.press));
    return { index, turn: turnsAt(index, this.at, count) - 1 + part, shift: 1 - part };
  }

  /** 返回翻在半空的牌把环扣往左带了多少度。 */
  private paint(): number {
    const count = this.ids.length;
    let tug = 0;
    const view = `perspective(var(--eye)) rotateX(${this.pitch.at.toFixed(2)}deg) rotateY(${this.yaw.at.toFixed(2)}deg)`;
    for (const [id, tag] of this.tags) {
      const node = this.nodes.get(id);
      if (!node) continue;
      const pose = poseOf(tag, count);
      const style = node.style;
      const hidden = pose.opacity <= 0;
      if (hidden && style.visibility === "hidden") continue;
      tug = Math.min(tug, tugOf(pose));
      style.transform = transformOf(pose, view);
      style.opacity = pose.opacity === 1 ? "" : pose.opacity.toFixed(3);
      style.visibility = hidden ? "hidden" : "";
      style.zIndex = String(pose.z);
      if (pose.back !== node.hasAttribute("data-back"))
        node.toggleAttribute("data-back", pose.back);
      if (pose.air !== node.hasAttribute("data-air")) node.toggleAttribute("data-air", pose.air);
      if (pose.under !== node.hasAttribute("data-under"))
        node.toggleAttribute("data-under", pose.under);
      const shaded = !hidden && pose.shade > 0.004;
      if (shaded !== node.hasAttribute("data-shaded")) node.toggleAttribute("data-shaded", shaded);
      if (shaded)
        node
          .querySelector<HTMLElement>(".dk-tag-shade")
          ?.style.setProperty("opacity", pose.shade.toFixed(3));
    }
    return tug;
  }

  private listen(list: HTMLElement, on: boolean) {
    const act = on ? "addEventListener" : "removeEventListener";
    list[act]("pointerdown", this.onDown as EventListener);
    list[act]("pointermove", this.onMove as EventListener);
    list[act]("pointerup", this.onUp as EventListener);
    list[act]("pointercancel", this.onCancel as EventListener);
    list[act]("lostpointercapture", this.onLost as EventListener);
    list[act]("click", this.onClick as EventListener, true);
    list[act]("pointerleave", this.onLeave as EventListener);
    // 横着划触控板会触发浏览器的后退，要拦下来，所以不能是 passive。
    if (on) list.addEventListener("wheel", this.onWheel, { passive: false });
    else list.removeEventListener("wheel", this.onWheel);
  }

  private readonly onDown = (event: PointerEvent) => {
    this.swallowClick = false;
    if (event.button !== 0 || !event.isPrimary || this.ids.length < 2) return;
    if (event.target instanceof Element && event.target.closest(CONTROLS)) return;
    const front = this.nodes.get(this.ids[this.front()]);
    const hole = front?.querySelector(".dk-tag-hole")?.getBoundingClientRect();
    const height = front?.offsetHeight ?? 0;
    this.press = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      along: null,
      // 捏在环边上时力臂太短，一动就翻过头，至少按小半张牌算。
      arm: Math.max(height * 0.45, event.clientY - (hole ? hole.top + hole.height / 2 : 0)),
      width: front?.offsetWidth ?? 0,
      height,
      speed: 0,
      last: { to: 0, at: event.timeStamp },
    };
  };

  /** 鼠标指着：整摞转过来。手指和触控笔没有悬停，不转。 */
  private readonly aimView = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || this.press?.along || this.quiet()) return;
    const front = this.nodes.get(this.ids[this.front()]);
    if (!this.list || !front) return;
    const box = this.list.getBoundingClientRect();
    const place = (at: number, start: number, size: number) => ((at - start) / size) * 2 - 1;
    this.look = viewAt(
      place(event.clientX, box.left + front.offsetLeft, Math.max(1, front.offsetWidth)),
      place(event.clientY, box.top + front.offsetTop, Math.max(1, front.offsetHeight)),
    );
    this.run();
  };

  private readonly onLeave = () => {
    this.look = REST;
    this.run();
  };

  private readonly onMove = (event: PointerEvent) => {
    this.aimView(event);
    const press = this.press;
    if (!press || press.pointer !== event.pointerId) return;
    if (!press.along) {
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (Math.hypot(dx, dy) < SLOP) return;
      const upright = Math.abs(dx) <= Math.abs(dy);
      if (upright && event.pointerType !== "mouse") {
        // 手指上下划是在滚页面，横着划才翻；鼠标往上掀、往左拖都行。
        this.press = null;
        return;
      }
      this.onTouch();
      press.along = upright ? "y" : "x";
      press.x = event.clientX;
      press.y = event.clientY;
      // 正在连翻时被按住：翻到哪算哪。
      this.goal = this.at;
      this.list?.setPointerCapture?.(event.pointerId);
      this.list?.setAttribute("data-dragging", "");
    }
    this.pull = press.along === "y" ? event.clientY - press.y : event.clientX - press.x;
    const elapsed = event.timeStamp - press.last.at;
    if (elapsed > 0) {
      press.speed = 0.7 * ((this.pull - press.last.to) / elapsed) + 0.3 * press.speed;
      press.last = { to: this.pull, at: event.timeStamp };
    }
    this.run();
  };

  private readonly onUp = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.pointer !== event.pointerId) return;
    if (press.along) {
      this.swallowClick = true;
      // 停住再松手不算甩。
      const speed = event.timeStamp - press.last.at > 80 ? 0 : press.speed;
      const flung =
        Math.abs(speed) > 0.35 &&
        Math.abs(this.pull) > 12 &&
        Math.sign(speed) === Math.sign(this.pull);
      const against = Math.abs(speed) > 0.35 && Math.sign(speed) !== Math.sign(this.pull);
      const far = Math.abs(this.pull) > sizeOf(press) * 0.34;
      if (!against && (flung || far)) this.release(this.pull < 0 ? 1 : -1, speed);
      else this.release(0, 0);
      return;
    }
    this.press = null;
  };

  private readonly onCancel = (event: PointerEvent) => {
    if (this.press?.pointer !== event.pointerId) return;
    if (this.press.along) this.release(0, 0);
    this.press = null;
  };

  /** 手指按下时浏览器先把它绑在被按的元素上，改绑到整排时那边会报一次丢失，不算数。 */
  private readonly onLost = (event: PointerEvent) => {
    if (event.target === this.list) this.onCancel(event);
  };

  private release(by: -1 | 0 | 1, speed: number) {
    const press = this.press;
    const held = this.held();
    if (held && press && by !== 0) {
      const tag = this.tags.get(this.ids[held.index]);
      if (tag)
        tag.turnSpeed =
          Math.sign(by) * Math.min(5, (Math.abs(speed) * 1000) / (2 * Math.PI * gripOf(press)));
    }
    this.press = null;
    this.pull = 0;
    this.list?.removeAttribute("data-dragging");
    this.at += by;
    this.goal = this.at;
    this.mark();
    if (this.quiet()) this.aim(this.goal);
    this.run();
    if (by !== 0) for (const listener of this.listeners) listener();
  }

  private readonly onClick = (event: MouseEvent) => {
    if (this.swallowClick) {
      this.swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const node =
      event.target instanceof Element ? event.target.closest<HTMLElement>("[data-key-id]") : null;
    const index = node ? this.ids.indexOf(node.dataset.keyId ?? "") : -1;
    if (index >= 0 && index !== this.front()) this.goTo(index);
  };

  private readonly onWheel = (event: WheelEvent) => {
    if (this.ids.length < 2 || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.2) return;
    event.preventDefault();
    const amount = event.deltaX * (event.deltaMode === 1 ? 32 : 1);
    if (event.timeStamp - this.wheel.at > 180 || Math.sign(amount) !== Math.sign(this.wheel.sum))
      this.wheel.sum = 0;
    this.wheel.at = event.timeStamp;
    this.wheel.sum += amount;
    const steps = Math.trunc(this.wheel.sum / NOTCH);
    if (steps === 0) return;
    this.wheel.sum -= steps * NOTCH;
    this.step(steps);
  };
}
