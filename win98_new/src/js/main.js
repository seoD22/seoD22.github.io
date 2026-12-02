'use strict';

/* ==========================================================================
   Win98 Portfolio Script (multi-window)

   - Win98Window  : 개별 창 (열기/닫기/최소화/최대화/드래그)
   - WindowManager: 창 자동 등록, z-index/포커스, 겹침 방지(cascade)
   - Taskbar      : footer 작업표시줄 버튼
   - DesktopIcon  : 바탕화면 아이콘 → data-target(창 id)으로 창 열기
   - Tabs         : 창 안의 탭 (HTML 기반, 창마다 독립 동작)
   - Clock        : 작업표시줄 시계
   - Launcher     : [data-target] 버튼 → 창 열기 (data-tab 이 있으면 그 탭까지 선택)
   - BootScreen   : 인트로 부팅 화면 (진행바 → 사라짐)
   - WelcomePopup : 인트로 팝업 (접속 동의 체크 → Enter)
   - HelpPuppy    : 강아지 도우미 (말풍선 + 바로가기 버튼)

   [창 추가 방법]
   1) HTML에 .win-content 바로 아래 .window 를 복사하고 고유 id 부여
   2) 아이콘에 data-target="그 id" 지정
   → JS 수정 불필요
   ========================================================================== */


/* --------------------------------------------------------------------------
   Win98Window
   -------------------------------------------------------------------------- */
class Win98Window {
  /**
   * @param {HTMLElement} el          .window 요소 (id 필수)
   * @param {WindowManager} manager
   * @param {Object} [options]
   * @param {string} [options.title]       작업표시줄 표시명 (기본: data-title → .title-bar-text)
   * @param {boolean} [options.draggable=true]
   * @param {boolean} [options.maximizable=true]  false 면 더블클릭/버튼으로 최대화 불가 (HTML: data-maximizable="false")
   */
  constructor(el, manager, options = {}) {
    this.el = el;
    this.id = el.id;
    this.manager = manager;
    this.titleBar = el.querySelector(':scope > .title-bar');
    this.title = options.title
      ?? el.dataset.title
      ?? this.titleBar?.querySelector('.title-bar-text')?.textContent.trim()
      ?? 'Window';
    this.draggable = options.draggable ?? true;
    this.maximizable = options.maximizable ?? el.dataset.maximizable !== 'false';

    this.isOpen = false;
    this.isMinimized = false;
    this.isMaximized = false;
    this.prevRect = null;
    this.hasBeenPlaced = false;

    this.el.style.position = 'fixed';
    this.el.style.display = 'none';

    this.#bindControls();
    if (this.draggable) this.#bindDrag();
    
    this.maximizeBtn = this.titleBar?.querySelector('.title-bar-controls [aria-label="Maximize"]') ?? null;
    this.applyLayoutMode();

    // 창 어디든 누르면 맨 앞으로
    this.el.addEventListener('pointerdown', () => this.manager.focus(this));
  }

  /* ---------- public ---------- */

  open() {
    const wasClosed = !this.isOpen;

    if (wasClosed) {
      this.isOpen = true;
      this.el.style.display = '';
      this.#placeIfNeeded();
      this.manager.taskbar?.add(this);
    } else if (this.isMinimized) {
      this.el.style.display = '';
      this.#placeIfNeeded();
    }

    this.isMinimized = false;
    this.manager.focus(this);

    // 닫힘 → 열림 전환 시에만 알림 (최소화 복원, 이미 열린 창 재클릭은 제외)
    if (wasClosed) this.#emit('window:open');
  }

  close() {
    const wasOpen = this.isOpen;
    this.isOpen = false;
    this.isMinimized = false;
    this.el.style.display = 'none';
    this.manager.taskbar?.remove(this);
    this.manager.focusTopmost();

    if (wasOpen) this.#emit('window:close');
  }

  minimize() {
    this.isMinimized = true;
    this.el.style.display = 'none';
    this.manager.focusTopmost();
  }

  toggleMaximize() {
    if (this.manager.isCompact || !this.maximizable) return;
    this.isMaximized ? this.#restore() : this.#maximize();
  }

  /** 작업표시줄 버튼 클릭: 최소화 ↔ 복원 / 뒤에 있으면 앞으로 */
  toggleFromTaskbar() {
    if (this.isMinimized) this.open();
    else if (this.manager.activeWindow === this) this.minimize();
    else this.manager.focus(this);
  }

  /* ---------- private ---------- */

  /** 창 요소에 커스텀 이벤트 발행 (jQuery .on() / addEventListener 모두 수신 가능) */
  #emit(type) {
    this.el.dispatchEvent(new CustomEvent(type, { detail: { win: this } }));
  }

  #bindControls() {
    const actions = {
      Minimize: () => this.minimize(),
      Maximize: () => this.toggleMaximize(),
      Close: () => this.close(),
    };

    // :scope > 로 중첩된 하위 .window(탭 패널 등)의 버튼과 섞이지 않게 함
    this.titleBar?.querySelectorAll('.title-bar-controls [aria-label]').forEach((btn) => {
      const action = actions[btn.getAttribute('aria-label')];
      if (action) btn.addEventListener('click', action);
    });

    // 하단 OK / Cancel 버튼 → 닫기
    this.el.querySelectorAll(':scope > .window-body > .btn-wrap .win-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    // 타이틀바 더블클릭 → 최대화 토글
    this.titleBar?.addEventListener('dblclick', (e) => {
      if (e.target.closest('.title-bar-controls')) return;
      this.toggleMaximize();
    });
  }

  #bindDrag() {
    if (!this.titleBar) return;
    let startX, startY, originLeft, originTop;

    const onMove = (e) => {
      const minLeft = -this.el.offsetWidth + 60;
      const maxLeft = window.innerWidth - 60;
      const maxTop = window.innerHeight - 60;
      const left = Math.min(Math.max(originLeft + e.clientX - startX, minLeft), maxLeft);
      const top = Math.min(Math.max(originTop + e.clientY - startY, 0), maxTop);
      this.el.style.left = `${left}px`;
      this.el.style.top = `${top}px`;
    };

    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      this.el.classList.remove('is-dragging');
    };

    this.titleBar.addEventListener('pointerdown', (e) => {
      // 태블릿 이하 / 최대화 상태 / 컨트롤 버튼 클릭이면 드래그 안 함
      if (this.manager.isCompact || this.isMaximized || e.target.closest('.title-bar-controls')) return;
      e.preventDefault();
      const rect = this.el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      originLeft = rect.left;
      originTop = rect.top;
      this.el.classList.add('is-dragging');
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  }

  /** 화면 크기(태블릿 이하 / 데스크탑)에 맞춰 창 동작 전환 */
  applyLayoutMode() {
    const compact = this.manager.isCompact;

    if (this.maximizeBtn) this.maximizeBtn.disabled = compact;

    if (compact) this.#resetToCss();
    else if (this.isOpen && !this.isMinimized) this.#placeIfNeeded();
  }

  /** 데스크탑에서 아직 위치를 안 잡은 창만 중앙 배치 (compact 에서는 CSS 가 담당) */
  #placeIfNeeded() {
    if (this.manager.isCompact || this.hasBeenPlaced) return;
    this.#center(this.manager.nextCascadeOffset());
  }

  /** JS 가 넣은 인라인 위치/크기를 지워서 SCSS 의 가운데 정렬로 되돌림 */
  #resetToCss() {
    Object.assign(this.el.style, {
      left: '', top: '', transform: '', margin: '',
      width: '', maxWidth: '', height: '',
    });
    this.el.classList.remove('is-maximized', 'is-dragging');
    this.isMaximized = false;
    this.prevRect = null;
    this.hasBeenPlaced = false;
  }

  #center(offset = 0) {
    // display 상태에서 크기를 측정해야 하므로 open()에서 display 해제 후 호출
    const rect = this.el.getBoundingClientRect();
    const left = Math.max((window.innerWidth - rect.width) / 2 + offset, 0);
    const top = Math.max((window.innerHeight - rect.height) / 2 - 20 + offset, 0);
    this.el.style.transform = 'none';
    this.el.style.margin = '0';
    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
    this.hasBeenPlaced = true;
  }

  #maximize() {
    const rect = this.el.getBoundingClientRect();
    this.prevRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    const taskbarH = this.manager.taskbar?.height ?? 0;

    Object.assign(this.el.style, {
      left: '0px',
      top: '0px',
      width: '100%',
      maxWidth: 'none',
      height: `calc(100% - ${taskbarH}px)`,
    });
    this.el.classList.add('is-maximized');
    this.isMaximized = true;
  }

  #restore() {
    const r = this.prevRect;
    if (r) {
      Object.assign(this.el.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        maxWidth: '',
        height: `${r.height}px`,
      });
    }
    this.el.classList.remove('is-maximized');
    this.isMaximized = false;
  }
}


/* --------------------------------------------------------------------------
   WindowManager
   -------------------------------------------------------------------------- */
class WindowManager {
  /**
   * @param {Object} [options]
   * @param {number} [options.baseZIndex=100]
   * @param {number} [options.cascadeStep=28]  새 창마다 어긋나는 간격(px)
   * @param {number} [options.cascadeMax=6]    몇 개 뒤에 다시 처음 위치로 돌아갈지
   */
  constructor(options = {}) {
    this.windows = new Map();   // id → Win98Window
    this.zIndex = options.baseZIndex ?? 100;
    this.cascadeStep = options.cascadeStep ?? 28;
    this.cascadeMax = options.cascadeMax ?? 6;
    this.cascadeIndex = 0;
    this.activeWindow = null;
    this.taskbar = null;

    // 태블릿 이하(기본 1024px): 드래그/최대화 끄고 창 위치·크기 고정
    this.compactQuery = window.matchMedia(`(max-width: ${options.compactBreakpoint ?? 1024}px)`);
    this.compactQuery.addEventListener('change', () => {
      this.windows.forEach((win) => win.applyLayoutMode());
    });
  }

  /** "#id" / ".id" / "id" 어떤 형태로 와도 id로 통일 */
  static normalizeKey(target) {
    return String(target ?? '').trim().replace(/^[#.]/, '');
  }

  get isCompact() {
    return this.compactQuery.matches;
  }

  /** selector에 일치하는 모든 창을 한 번에 등록 */
  registerAll(selector) {
    document.querySelectorAll(selector).forEach((el) => this.register(el));
    return this;
  }

  register(el, options = {}) {
    if (!el.id) {
      console.warn('[WindowManager] id가 없는 창은 등록할 수 없습니다.', el);
      return null;
    }
    const win = new Win98Window(el, this, options);
    this.windows.set(el.id, win);
    return win;
  }

  get(target) {
    return this.windows.get(WindowManager.normalizeKey(target)) ?? null;
  }

  open(target) {
    const win = this.get(target);
    if (!win) {
      console.warn(`[WindowManager] 등록되지 않은 창: ${target}`);
      return null;
    }
    win.open();
    return win;
  }

  close(target) {
    this.get(target)?.close();
  }

  nextCascadeOffset() {
    const offset = (this.cascadeIndex % this.cascadeMax) * this.cascadeStep;
    this.cascadeIndex += 1;
    return offset;
  }

  focus(win) {
    this.activeWindow = win;
    win.el.style.zIndex = ++this.zIndex;
    this.windows.forEach((w) => w.el.classList.toggle('is-active', w === win));
    this.taskbar?.setActive(win);
  }

  focusTopmost() {
    const visible = [...this.windows.values()].filter((w) => w.isOpen && !w.isMinimized);
    if (!visible.length) {
      this.activeWindow = null;
      this.windows.forEach((w) => w.el.classList.remove('is-active'));
      this.taskbar?.setActive(null);
      return;
    }
    const top = visible.reduce((a, b) =>
      Number(a.el.style.zIndex) > Number(b.el.style.zIndex) ? a : b
    );
    this.focus(top);
  }
}


/* --------------------------------------------------------------------------
   Taskbar (footer)
   -------------------------------------------------------------------------- */
class Taskbar {
  /**
   * @param {HTMLElement} footer
   * @param {WindowManager} manager
   */
  constructor(footer, manager) {
    this.footer = footer;
    this.manager = manager;
    this.buttons = new Map(); // Win98Window → button

    this.list = footer.querySelector('.taskbar-items');
    if (!this.list) {
      this.list = document.createElement('div');
      this.list.className = 'taskbar-items';
      footer.querySelector('.btn-start')?.after(this.list) ?? footer.append(this.list);
    }

    manager.taskbar = this;
  }

  get height() {
    return this.footer.offsetHeight;
  }

  add(win) {
    if (this.buttons.has(win)) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'win-btn task-btn';
    btn.textContent = win.title;
    btn.addEventListener('click', () => win.toggleFromTaskbar());
    this.list.append(btn);
    this.buttons.set(win, btn);
  }

  remove(win) {
    this.buttons.get(win)?.remove();
    this.buttons.delete(win);
  }

  setActive(win) {
    this.buttons.forEach((btn, w) => btn.classList.toggle('is-active', w === win));
  }
}


/* --------------------------------------------------------------------------
   DesktopIcon
   -------------------------------------------------------------------------- */
class DesktopIcon {
  static #all = [];

  /**
   * @param {HTMLElement} el          .bg-icon 버튼
   * @param {WindowManager} manager
   * @param {Object} [options]
   * @param {string} [options.target]       열 창의 id (기본: data-target)
   * @param {'click'|'dblclick'} [options.openOn='click']
   */
  constructor(el, manager, options = {}) {
    this.el = el;
    this.manager = manager;
    this.target = options.target ?? el.dataset.target;
    this.openOn = options.openOn ?? 'click';

    DesktopIcon.#all.push(this);

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.select();
      if (this.openOn === 'click') this.open();
    });
    if (this.openOn === 'dblclick') {
      el.addEventListener('dblclick', () => this.open());
    }
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this.openOn === 'dblclick') this.open();
    });
  }

  select() {
    DesktopIcon.deselectAll();
    this.el.classList.add('is-selected');
  }

  open() {
    if (!this.target) return;   // data-target 없는 아이콘은 아무것도 열지 않음
    this.manager.open(this.target);
  }

  static deselectAll() {
    DesktopIcon.#all.forEach((icon) => icon.el.classList.remove('is-selected'));
  }
}


/* --------------------------------------------------------------------------
   Tabs  (창 하나당 인스턴스 하나)
   HTML 기반: 탭은 data-tab, 패널은 data-panel 로 연결
   -------------------------------------------------------------------------- */
class Tabs {
  /**
   * @param {HTMLElement} root  탭이 들어있는 창 요소
   * @param {Object} [options]
   * @param {Function} [options.onChange]  (tabKey, index) => void
   */
  constructor(root, options = {}) {
    this.root = root;
    this.tablist = root.querySelector('[role="tablist"]');
    this.tabs = this.tablist ? [...this.tablist.querySelectorAll('[role="tab"]')] : [];
    this.onChange = options.onChange;

    if (!this.tabs.length) return;

    this.tabs.forEach((tab, i) => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();          // href="#tabs" 점프 방지
        this.select(i);
      });
      tab.addEventListener('keydown', (e) => this.#onKeydown(e, i));
    });

    const initial = this.tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    this.select(initial >= 0 ? initial : 0);
  }

  #panel(key) {
    return this.root.querySelector(`[role="tabpanel"][data-panel="${key}"]`);
  }

  select(index) {
    const next = this.tabs[index];
    if (!next) return;

    this.tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;

      const panel = this.#panel(tab.dataset.tab);
      if (panel) panel.style.display = active ? '' : 'none';
    });

    this.onChange?.(next.dataset.tab, index);
  }

  /** data-tab 값으로 탭 선택 (예: 'workExperience') */
  selectByKey(key) {
    const index = this.tabs.findIndex((tab) => tab.dataset.tab === key);
    if (index >= 0) this.select(index);
  }

  #onKeydown(e, i) {
    const last = this.tabs.length - 1;
    const map = {
      ArrowRight: i === last ? 0 : i + 1,
      ArrowLeft: i === 0 ? last : i - 1,
      Home: 0,
      End: last,
    };
    if (!(e.key in map)) return;
    e.preventDefault();
    this.select(map[e.key]);
    this.tabs[map[e.key]].focus();
  }
}


/* --------------------------------------------------------------------------
   Clock
   -------------------------------------------------------------------------- */
class Clock {
  /**
   * @param {HTMLElement} footer
   */
  constructor(footer) {
    this.el = footer.querySelector('.clock');
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'clock';
      footer.append(this.el);
    }
    this.update();
    setInterval(() => this.update(), 1000 * 15);
  }

  update() {
    this.el.textContent = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}


/* --------------------------------------------------------------------------
   ScrollSpy  (트리 메뉴 ↔ 스크롤 영역 연동)
   - 링크 클릭 → 해당 섹션으로 스크롤 (창이 position: fixed 이므로
     scrollIntoView 대신 컨테이너 scrollTop 으로만 이동)
   - 컨테이너 스크롤 → 현재 섹션에 해당하는 링크에 .is-active
   -------------------------------------------------------------------------- */
class ScrollSpy {
  /**
   * @param {HTMLElement} menu   링크(<a href="#id">)들이 들어있는 요소 (예: .tree-view)
   * @param {HTMLElement} container  스크롤되는 영역
   * @param {Object} [options]
   * @param {number} [options.offset=8]  섹션 상단 여백(px)
   */
  constructor(menu, container, options = {}) {
    this.menu = menu;
    this.container = container;
    this.offset = options.offset ?? 8;
    this.locked = false;
    this.ticking = false;

    this.links = [...menu.querySelectorAll('a[href^="#"]')];
    this.items = this.links
      .map((link) => ({
        link,
        section: container.querySelector(link.getAttribute('href')),
      }))
      .filter((item) => item.section);

    if (!this.items.length) return;

    this.items.forEach(({ link, section }) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();   // 주소 점프 + summary 접힘/펼침 방지
        this.scrollTo(section);
        this.setActive(link);
      });
    });

    container.addEventListener('scroll', () => this.#onScroll(), { passive: true });
    this.update();
  }

  /** 컨테이너 안에서 section 위치로 부드럽게 이동 */
  scrollTo(section) {
    const top =
      section.getBoundingClientRect().top -
      this.container.getBoundingClientRect().top +
      this.container.scrollTop -
      this.offset;

    // 이동 중에는 스크롤 이벤트로 active가 깜빡이지 않도록 잠깐 잠금
    this.locked = true;
    clearTimeout(this.lockTimer);
    this.lockTimer = setTimeout(() => (this.locked = false), 700);

    this.container.scrollTo({ top, behavior: 'smooth' });
  }

  /** 현재 스크롤 위치 기준으로 active 갱신 */
  update() {
    if (this.locked) return;

    const c = this.container;
    const baseTop = c.getBoundingClientRect().top;
    const atBottom = c.scrollTop + c.clientHeight >= c.scrollHeight - 2;

    let current = this.items[0];
    if (atBottom) {
      current = this.items[this.items.length - 1];
    } else {
      this.items.forEach((item) => {
        const top = item.section.getBoundingClientRect().top - baseTop;
        if (top <= this.offset + 1) current = item;
      });
    }
    this.setActive(current.link);
  }

  setActive(activeLink) {
    this.links.forEach((link) => {
      const on = link === activeLink;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });

    // 접혀있는 <details> 안의 항목이 active 면 자동으로 펼침
    const details = activeLink.closest('details');
    if (details && !details.open) details.open = true;
  }

  #onScroll() {
    if (this.ticking) return;
    this.ticking = true;
    requestAnimationFrame(() => {
      this.update();
      this.ticking = false;
    });
  }
}


/* --------------------------------------------------------------------------
   FontToggle  (강아지 말풍선의 '폰트 바꾸기' 버튼 — data-action="font")
   - body 에 클래스를 토글
   - 선택한 상태를 localStorage 에 저장해서 새로고침해도 유지
   -------------------------------------------------------------------------- */
class FontToggle {
  /**
   * @param {HTMLElement} button
   * @param {string} [className='font-pretendard']
   */
  constructor(button, className = 'font-pretendard') {
    this.button = button;
    this.className = className;
    this.storageKey = 'portfolio-font';

    if (this.#load()) this.#apply(true);
    else button.setAttribute('aria-pressed', 'false');

    button.addEventListener('click', () => {
      this.#apply(!document.body.classList.contains(this.className));
    });
  }

  #apply(on) {
    document.body.classList.toggle(this.className, on);
    this.button.setAttribute('aria-pressed', String(on));
    this.#save(on);
  }

  // 저장소를 못 쓰는 환경(시크릿 모드 등)에서도 에러 없이 동작
  #load() {
    try { return localStorage.getItem(this.storageKey) === 'on'; }
    catch { return false; }
  }
  #save(on) {
    try { localStorage.setItem(this.storageKey, on ? 'on' : 'off'); }
    catch { /* 무시 */ }
  }
}


/* --------------------------------------------------------------------------
   Launcher  ([data-target] 버튼 → 창 열기)
   - data-target : 열 창의 id
   - data-tab    : (선택) 그 창 안에서 먼저 보여줄 탭의 data-tab 값
   -------------------------------------------------------------------------- */
class Launcher {
  /** @param {WindowManager} manager */
  constructor(manager) {
    this.manager = manager;
  }

  /** 창을 열고, tabKey 가 있으면 해당 탭을 선택 */
  open(target, tabKey) {
    const win = this.manager.get(target);
    if (!win) {
      console.warn(`[Launcher] 등록되지 않은 창: ${target}`);
      return null;
    }
    // 탭을 먼저 바꾼 뒤 열어야, 창 크기가 바뀐 탭 기준으로 가운데 배치됨
    if (tabKey) win.tabs?.selectByKey(tabKey);
    win.open();

    // 눌렀던 버튼(말풍선/팝업)은 곧 사라지므로, 키보드 포커스가 페이지 맨 앞으로 튀지 않게 창으로 옮김
    win.el.tabIndex = -1;
    win.el.focus({ preventScroll: true });
    return win;
  }

  /**
   * root 안의 [data-target] 요소를 모두 연결
   * @param {HTMLElement} root
   * @param {(win: Win98Window, el: HTMLElement) => void} [onLaunch]  창이 열린 뒤 호출
   */
  bind(root, onLaunch) {
    root.querySelectorAll('[data-target]').forEach((el) => {
      el.addEventListener('click', () => {
        const win = this.open(el.dataset.target, el.dataset.tab);
        if (win) onLaunch?.(win, el);
      });
    });
  }
}


/* --------------------------------------------------------------------------
   BootScreen  (인트로 부팅 화면)
   - 진행바가 블록 단위로 불규칙하게 차오른 뒤 서서히 사라지고, 요소는 제거됨
   - play() 는 부팅이 끝나면 resolve 되는 Promise 를 반환
   - 모션 줄이기(prefers-reduced-motion) 설정이면 짧게 끝냄
   -------------------------------------------------------------------------- */
class BootScreen {
  static BLOCK_WIDTH = 18;   // 98.css 진행바 한 칸(16px + 틈 2px)
  static BAR_PADDING = 8;    // 98.css 진행바 좌우 padding(4px × 2)

  /**
   * @param {HTMLElement} el   .boot-screen
   * @param {Object} [options]
   * @param {number} [options.duration=3200]   진행바가 가득 찰 때까지(ms)
   * @param {number} [options.holdAfter=500]   100% 후 잠깐 머무는 시간(ms)
   */
  constructor(el, options = {}) {
    this.el = el;
    this.bar = el.querySelector('.progress-indicator');
    this.fill = el.querySelector('.progress-indicator-bar');

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.duration = reduced ? 600 : (options.duration ?? 3200);
    this.holdAfter = reduced ? 200 : (options.holdAfter ?? 500);
  }

  play() {
    return new Promise((resolve) => {
      if (!this.bar || !this.fill) {
        this.#leave(resolve);
        return;
      }

      // 칸이 반쪽으로 잘리지 않도록, 들어갈 수 있는 칸 수만큼만 채움
      const { BLOCK_WIDTH, BAR_PADDING } = BootScreen;
      const blocks = Math.max(Math.floor((this.bar.clientWidth - BAR_PADDING) / BLOCK_WIDTH), 1);

      // 칸마다 걸리는 시간을 불규칙하게 (옛날 설치 화면처럼 멈칫하며 진행)
      const weights = Array.from({ length: blocks }, () => 0.4 + Math.random() * 1.2);
      const total = weights.reduce((sum, w) => sum + w, 0);

      let done = 0;
      const step = () => {
        done += 1;
        this.fill.style.width = `${done * BLOCK_WIDTH}px`;
        this.bar.setAttribute('aria-valuenow', String(Math.round((done / blocks) * 100)));

        if (done < blocks) setTimeout(step, (weights[done] / total) * this.duration);
        else setTimeout(() => this.#leave(resolve), this.holdAfter);
      };
      setTimeout(step, (weights[0] / total) * this.duration);
    });
  }

  #leave(resolve) {
    this.el.classList.add('is-leaving');

    const finish = () => {
      this.el.remove();
      resolve();
    };
    this.el.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 600);   // 전환 효과가 없는 환경(모션 줄이기 등)에서도 반드시 끝나도록
  }
}


/* --------------------------------------------------------------------------
   WelcomePopup  (인트로 팝업)
   - 접속 동의에 체크해야 Enter 버튼이 활성화됨 (닫기 버튼은 비활성)
   - CONTENT 목록 버튼: 해당 창을 열고, 팝업은 닫힘 (= 바로 입장)
   - 목록 위로 마우스를 올리거나 키보드로 이동하면 강조 표시가 따라감
   -------------------------------------------------------------------------- */
// class WelcomePopup {
//   /**
//    * @param {HTMLElement} el          #window-welcome
//    * @param {WindowManager} manager
//    * @param {Launcher} launcher
//    * @param {Object} [options]
//    * @param {() => void} [options.onEnter]   Enter 버튼으로 입장했을 때
//    */
//   constructor(el, manager, launcher, options = {}) {
//     this.win = manager.get(el.id);
//     this.agree = el.querySelector('input[type="checkbox"]');
//     this.enterBtn = el.querySelector('#welcome-enter');
//     this.topics = [...el.querySelectorAll('.topic-list li')];
//     this.onEnter = options.onEnter;

//     // 새로고침 시 브라우저가 체크 상태를 복원해도 버튼 상태와 어긋나지 않게 맞춤
//     this.#syncEnterButton();
//     this.agree.addEventListener('change', () => this.#syncEnterButton());

//     this.enterBtn.addEventListener('click', () => {
//       this.win.close();
//       this.onEnter?.();
//     });

//     // 강조 표시 이동
//     this.topics.forEach((li) => {
//       const btn = li.querySelector('button');
//       ['mouseenter', 'focus'].forEach((type) => btn.addEventListener(type, () => this.#activate(li)));
//     });

//     // 바로가기 버튼 → 창 열고 팝업 닫기
//     launcher.bind(el, () => this.win.close());
//   }

//   show() {
//     this.win.open();
//     this.topics[0]?.querySelector('button')?.focus();
//   }

//   #syncEnterButton() {
//     this.enterBtn.disabled = !this.agree.checked;
//   }

//   #activate(target) {
//     this.topics.forEach((li) => li.classList.toggle('is-active', li === target));
//   }
// }


/* --------------------------------------------------------------------------
   HelpPuppy  (강아지 도우미)
   - 강아지를 누르면 말풍선이 열리고/닫힘 (Esc, × 버튼으로도 닫힘)
   - 말풍선 안 [data-target] 버튼: 창을 열고 말풍선은 닫음
   - 자동으로 한 번 말을 거는 건 바깥(Init)에서 open() 으로 처리
   -------------------------------------------------------------------------- */
class HelpPuppy {
  /**
   * @param {HTMLElement} root   .help-puppy
   * @param {Launcher} launcher
   */
  constructor(root, launcher) {
    this.root = root;
    this.toggleBtn = root.querySelector('.puppy-btn');
    this.bubble = root.querySelector('.bubble');
    this.closeBtn = root.querySelector('.bubble-close');

    this.toggleBtn.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    this.closeBtn.addEventListener('click', () => this.close({ restoreFocus: true }));

    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close({ restoreFocus: true });
    });

    launcher.bind(this.bubble, () => this.close());
  }

  get isOpen() {
    return !this.bubble.hidden;
  }

  open() {
    this.bubble.hidden = false;
    this.toggleBtn.setAttribute('aria-expanded', 'true');
  }

  /** @param {{restoreFocus?: boolean}} [options]  true 면 강아지 버튼으로 포커스를 돌려줌 */
  close({ restoreFocus = false } = {}) {
    this.bubble.hidden = true;
    this.toggleBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) this.toggleBtn.focus();
  }
}


/* ==========================================================================
   Init
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  const footer = document.querySelector('footer');
  const manager = new WindowManager();

  new Taskbar(footer, manager);
  new Clock(footer);

  /* 팝업 창 일괄 등록 (탭 패널 같은 중첩 .window 는 제외됨) */
  manager.registerAll('.win-content > .window');

  /* 창마다 탭 초기화 + data-open="true" 인 창은 처음부터 열기 */
  manager.windows.forEach((win) => {
    win.tabs = new Tabs(win.el);   // Launcher 가 data-tab 으로 탭을 고를 수 있게 보관
    if (win.el.dataset.open === 'true') win.open();
  });

  /* 바탕화면 아이콘 */
  document.querySelectorAll('.bg-icon').forEach((el) => new DesktopIcon(el, manager));
  document.addEventListener('click', () => DesktopIcon.deselectAll());

  /* 스크롤 스파이: [data-scrollspy="#컨테이너id"] 인 메뉴마다 연결 */
  document.querySelectorAll('[data-scrollspy]').forEach((menu) => {
    const container = document.querySelector(menu.dataset.scrollspy);
    if (container) new ScrollSpy(menu, container);
  });

  /* 폰트 바꾸기 */
  const fontBtn = document.querySelector('.help-puppy [data-action="font"]');
  if (fontBtn) new FontToggle(fontBtn);

  /* 강아지 도우미 + 인트로(부팅 → 웰컴 팝업 → 입장하면 강아지가 한 번 말을 검) */
  const launcher = new Launcher(manager);
  const puppyEl = document.querySelector('.help-puppy');
  const puppy = puppyEl ? new HelpPuppy(puppyEl, launcher) : null;
  const greet = () => setTimeout(() => puppy?.open(), 400);

  const welcomeEl = document.getElementById('window-welcome');
  const welcome = welcomeEl ? new WelcomePopup(welcomeEl, manager, launcher, { onEnter: greet }) : null;

  const bootEl = document.querySelector('.boot-screen');
  if (bootEl) {
    new BootScreen(bootEl).play().then(() => (welcome ? welcome.show() : greet()));
  } else if (welcome) {
    welcome.show();
  } else {
    greet();
  }
});


/* --------------------------------------------------------------------------
   ChatPlayer  (자기소개서 대화 재생)
   - 창이 열리는 순간(window:open 이벤트) 재생을 시작
   - 요소는 DOM 준비 후, 창(root) 안에서만 찾음
   -------------------------------------------------------------------------- */
class ChatPlayer {
  /**
   * @param {string|HTMLElement} root   대화가 들어있는 창 (예: '#window-intro')
   * @param {Array<{name:string, text:string, delay:number}>} script
   * @param {Object} [options]
   * @param {string} [options.guestName='익명의 방문자']   오른쪽(one) 말풍선으로 표시할 이름
   * @param {boolean} [options.once=true]         한 번만 재생할지
   * @param {Object} [options.selectors]
   */
  constructor(root, script, options = {}) {
    this.$root = $(root);
    this.script = script;
    this.guestName = options.guestName ?? '익명의 방문자';
    this.once = options.once ?? true;

    const sel = {
      container: '.chat-container',
      list: '#discussion',
      status: '.is-writting',      // HTML 클래스명 철자 그대로
      ...options.selectors,
    };
    this.$container = this.$root.find(sel.container);
    this.$list = this.$root.find(sel.list);
    this.$status = this.$root.find(sel.status);

    this.timers = [];
    this.hasPlayed = false;

    if (!this.$root.length) {
      console.warn(`[ChatPlayer] 창을 찾을 수 없습니다: ${root}`);
      return;
    }

    // 창이 열릴 때 자동 재생 (아이콘 클릭 → manager.open → window:open)
    this.$root.on('window:open', () => this.start());
  }

  start() {
    if (this.once && this.hasPlayed) return;
    this.hasPlayed = true;
    this.stop();
    this.$list.empty();

    let totalDelay = 0;
    this.script.forEach((item) => {
      totalDelay += item.delay;
      this.timers.push(setTimeout(() => this.#render(item), totalDelay));
    });
  }

  stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  reset() {
    this.stop();
    this.hasPlayed = false;
    this.$list.empty();
  }

  #render(item) {
    const isGuest = item.name === this.guestName;

    // 1. 말풍선 추가 (.text() 사용 → HTML 주입 방지)
    this.$list.append(
      $('<li>')
        .addClass(isGuest ? 'guest' : 'host')
        .append($('<p class="name">').text(`${item.name} :`))
        .append($('<p class="text">').text(item.text))
    );

    // 2. 상태 메시지
    if (isGuest) {
      this.$status.text(`${item.name}님이 메시지를 작성하는 중...`);
    } else {
      const now = new Date();
      const time = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
      const date = `${now.getFullYear()}년 ${String(now.getMonth() + 1).padStart(2, '0')}월 ${String(now.getDate()).padStart(2, '0')}일`;
      this.$status.text(`마지막으로 받은 메시지: ${date} ${time}`);
    }

    // 3. 스크롤 하단 이동
    const box = this.$container[0];
    if (box) this.$container.scrollTop(box.scrollHeight);
  }
}


/* ==========================================================================
   자기소개서 대화 데이터 + 초기화
   ========================================================================== */
const discussion = [
  { name: "윤서희_퍼블리셔[구직중]", text: "안녕하세요!", delay: 1000 },
  { name: "윤서희_퍼블리셔[구직중]", text: "제 포트폴리오 사이트에 방문해주셔서 감사합니다! 😁", delay: 1000 },
  { name: "익명의 방문자", text: "안녕하세요 서희님!", delay: 2000 },
  { name: "익명의 방문자", text: "에이전시랑 대형 플랫폼 운영 둘 다 경험이 있으시네요! 퍼블리셔로서 본인만의 가장 큰 강점은 뭐라고 생각하세요?", delay: 1000 },
  { name: "윤서희_퍼블리셔[구직중]", text: "제 강점은 '빠른 현장 적응력'과 '웹 표준을 고려하는 꼼꼼함'입니다!", delay: 1900 },
  { name: "윤서희_퍼블리셔[구직중]", text: "첫 에이전시에서 10개월 동안 다수의 병원 사이트를 구축하며 타이트한 일정 속에서도 빠르게 화면을 그려내는 기틀을 다졌습니다.!", delay: 1900 },
  { name: "윤서희_퍼블리셔[구직중]", text: "엘루오씨앤씨에서는 대형 플랫폼을 운영하며 alt 속성이나 aria-label 하나가 누군가에게는 서비스 이용을 결정짓는 큰 장벽이 된다는 걸 배웠어요. 텍스트 하나, 버튼 하나도 스크린 리더 흐름을 고려하며 마크업하는, 기본에 충실한 퍼블리셔입니다! 😊", delay: 1900 },
  { name: "익명의 방문자", text: "대규모 프로젝트를 담당하셨다고 들었어요. 팀 협업이나 개발 파트와의 소통은 어떻게 진행하셨나요?", delay: 2000 },
  { name: "윤서희_퍼블리셔[구직중]", text: "수많은 페이지와 이벤트를 상시 운영해야 했기 때문에 소스 충돌을 줄이고 소통 구조를 단순화하는 것에 집중했어요! 🛠️", delay: 1900 },
  { name: "윤서희_퍼블리셔[구직중]", text: "팀 내에 Git Flow 방법론을 제안·도입해서 브랜치 전략을 철저히 지키며 이력을 체계적으로 관리했고, SCSS를 활용해 중복되던 스타일을 공통 컴포넌트와 변수로 모듈화했습니다.", delay: 1900 },
  { name: "익명의 방문자", text: "퍼블리싱을 하다 보면 기획/개발 사이에서 일정이 촉박해지는 경우가 많은데, 이럴 땐 어떻게 극복하시나요?", delay: 2000 },
  { name: "윤서희_퍼블리셔[구직중]", text: "책임감으로 데드라인과 품질을 모두 지켜냅니다! 🔥", delay: 1900 },
  { name: "윤서희_퍼블리셔[구직중]", text: "제일 기억에 남는 건 셀프개통 페이지 대대적 리뉴얼 때였는데요, 주어진 작업 기간이 일주일 남짓으로 엄청 타이트했어요. 주말까지 반납하며 마크업 구조와 크로스 브라우징을 꼼꼼히 챙겼고, 덕분에 배포 일정에 맞춰 무사히 오픈할 수 있었습니다.", delay: 1900 },
  { name: "윤서희_퍼블리셔[구직중]", text: "그때 함께 고생했던 PM, PL 분들께 '일정을 확실히 지키는 신뢰할 수 있는 퍼블리셔'라는 평가를 받기도 했어요!", delay: 1900 },
  { name: "익명의 방문자", text: "서희님 이력을 보니 디자인 전공에 기획 경력까지 있으시네요! 이 경험들이 퍼블리싱 업무에도 도움이 되나요?", delay: 2000 },
  { name: "윤서희_퍼블리셔[구직중]", text: "네, 정말 큰 자산입니다!", delay: 1900 },
  { name: "윤서희_퍼블리셔[구직중]", text: "기획자와 디자이너의 고충을 이해할 수 있기 때문에, 실무 중 의견 조율이 필요할 때 각 파트의 어려움을 배려하며 중간에서 협업을 해내는 능력이 제 무기예요!", delay: 1900 }

];

$(() => {
  new ChatPlayer('#window-intro', discussion);
});