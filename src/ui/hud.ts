import { ORGANS, OrganId, OrganSpec, TOOL_LIST, ToolId, TOOLS } from '../data/organs';
import { AilmentRuntime } from '../world/worldBuilder';

export interface HudCallbacks {
  onStart: () => void;
  onSelectTool: (tool: ToolId) => void;
  onJumpToOrgan: (organId: OrganId) => void;
  onNextAilment: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onResetMission: () => void;
  onFireChange: (firing: boolean) => void;
  onQuizAnswer: (organId: OrganId, correct: boolean) => void;
}

export class BioHud {
  private root: HTMLElement;
  private cb: HudCallbacks;

  private landingEl!: HTMLElement;
  private activeEl!: HTMLElement;
  private organDotEl!: HTMLElement;
  private organNameEl!: HTMLElement;
  private organSystemEl!: HTMLElement;
  private organHealthPctEl!: HTMLElement;
  private organHealthFillEl!: HTMLElement;
  private bodyHealthPctEl!: HTMLElement;
  private bodyHealthFillEl!: HTMLElement;
  private curedCountEl!: HTMLElement;
  private mapCaptionEl!: HTMLElement;
  private mapNodeCircles = new Map<OrganId, SVGCircleElement>();
  private mapShipDot!: SVGCircleElement;

  private crosshairEl!: HTMLElement;
  private targetTagEl!: HTMLElement;
  private targetTitleEl!: HTMLElement;
  private targetMedEl!: HTMLElement;
  private targetToolEl!: HTMLElement;
  private targetHpFillEl!: HTMLElement;

  private waypointEl!: HTMLElement;
  private waypointArrowEl!: HTMLElement;

  private toolBtns = new Map<ToolId, HTMLButtonElement>();
  private camBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private fireBtn!: HTMLButtonElement;

  private drawerEl!: HTMLElement;
  private drawerBodyEl!: HTMLElement;
  private drawerOpen = false;
  private currentOrganId: OrganId = 'mouth';

  private toastEl!: HTMLElement;
  private toastTimer = 0;

  private victoryEl!: HTMLElement;
  private victoryQuizScoreEl!: HTMLElement;
  private victoryCuredEl!: HTMLElement;

  private quizAnswered = new Map<OrganId, number>();
  private quizScore = 0;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.cb = callbacks;
    this.buildDom();
  }

  private buildDom() {
    const mapLinks: Array<[OrganId, OrganId]> = [
      ['mouth', 'throat'],
      ['throat', 'lungs'],
      ['throat', 'heart'],
      ['heart', 'brain'],
      ['throat', 'stomach'],
      ['stomach', 'liver'],
      ['stomach', 'kidneys'],
      ['stomach', 'intestines']
    ];
    const organById = Object.fromEntries(ORGANS.map((o) => [o.id, o])) as Record<OrganId, OrganSpec>;

    const linkSvg = mapLinks
      .map(([a, b]) => {
        const pa = organById[a].mapPos;
        const pb = organById[b].mapPos;
        return `<line x1="${pa[0]}" y1="${pa[1]}" x2="${pb[0]}" y2="${pb[1]}" stroke="rgba(148,210,232,0.34)" stroke-width="2" stroke-linecap="round" />`;
      })
      .join('');

    const nodeSvg = ORGANS.map((o) => {
      const [x, y] = o.mapPos;
      return `
        <g class="map-node" data-organ="${o.id}">
          <circle cx="${x}" cy="${y}" r="10.5" fill="rgba(7,16,24,0.45)" stroke="rgba(255,255,255,0.12)" stroke-width="1" />
          <circle class="node-core" data-node-circle="${o.id}" cx="${x}" cy="${y}" r="6.2" fill="${o.accent}" stroke="#08131d" stroke-width="1.8" />
        </g>
      `;
    }).join('');

    const toolButtonsHtml = TOOL_LIST.map(
      (t) => `
      <button class="dock-btn ${t.id === 'laser' ? 'active' : ''}" data-tool="${t.id}" style="--tool-color:${t.color}" title="${t.desc}">
        <span class="key">${t.key}</span>
        <span>${t.shortName}</span>
      </button>`
    ).join('');

    this.root.innerHTML = `
      <!-- LANDING OVERLAY -->
      <div class="landing-overlay" id="landing-overlay">
        <div class="landing-badge"><span class="dot"></span> BioVoyager Mk-IV · Interactive Anatomy Mission</div>
        <div class="landing-center">
          <h1 class="landing-title">Explore Inside<br />the <span>Human Body</span></h1>
          <p class="landing-sub">
            Pilot a microscopic medical spaceship through the mouth, throat, lungs, beating heart, brain, stomach, liver, kidneys, and intestines. Study each organ and cure damaged tissue!
          </p>
          <button class="landing-cta" id="btn-start">
            <span>Enter Mouth &amp; Begin Mission</span>
            <span>→</span>
          </button>
        </div>
        <div class="landing-hints">
          <span><kbd>WASD</kbd> Fly</span>
          <span><kbd>Q/E</kbd> Down/Up</span>
          <span><kbd>Drag</kbd> Steer View</span>
          <span><kbd>Space</kbd> / <kbd>Click</kbd> Heal Beam</span>
          <span><kbd>1-3</kbd> Tools</span>
          <span><kbd>I</kbd> Study Info</span>
        </div>
      </div>

      <!-- ACTIVE IN-GAME HUD -->
      <div class="hud-active" id="hud-active">
        <!-- Top-Left Organ Status -->
        <div class="status-card">
          <div class="status-eyebrow">
            <span id="organ-system">Digestive Entry</span>
            <span id="cured-count">0/27 CURED</span>
          </div>
          <div class="status-organ-name">
            <span class="organ-dot" id="organ-dot"></span>
            <span id="organ-name">Oral Cavity</span>
          </div>
          <div class="bar-row">
            <div class="bar-label">
              <span>Organ Health</span>
              <strong id="organ-hp-pct">0%</strong>
            </div>
            <div class="bar-track"><div class="bar-fill" id="organ-hp-fill" style="width:0%"></div></div>
          </div>
          <div class="bar-row">
            <div class="bar-label">
              <span>Total Body Health</span>
              <strong id="body-hp-pct">0%</strong>
            </div>
            <div class="bar-track"><div class="bar-fill" id="body-hp-fill" style="width:0%;background:#38bdf8"></div></div>
          </div>
        </div>

        <!-- Top-Right Interactive X-Ray Body Map -->
        <div class="bodymap-card">
          <div class="bodymap-header">
            <span>Body Map</span>
            <span>Click to Fly</span>
          </div>
          <svg class="bodymap-svg" viewBox="0 0 160 220" aria-label="Interactive human body map">
            <!-- Subtle human silhouette -->
            <g fill="rgba(56,189,248,0.08)" stroke="rgba(103,232,249,0.28)" stroke-width="1.4">
              <circle cx="80" cy="28" r="19" />
              <rect x="72" y="46" width="16" height="16" rx="6" />
              <path d="M52,66 Q80,58 108,66 L124,132 L112,135 L103,90 L103,188 L88,214 L82,214 L82,168 L78,168 L78,214 L72,214 L57,188 L57,90 L48,135 L36,132 Z" />
            </g>
            ${linkSvg}
            ${nodeSvg}
            <circle id="map-ship-dot" cx="80" cy="44" r="3.2" fill="#ffffff" stroke="#22d3ee" stroke-width="2" />
          </svg>
          <div class="map-caption" id="map-caption">Oral Cavity</div>
        </div>

        <!-- Reticle & Lock-On Target Tag -->
        <div class="crosshair" id="crosshair"></div>
        <div class="target-tag" id="target-tag">
          <div class="target-tag-title" id="target-title"></div>
          <div class="target-tag-med" id="target-med"></div>
          <div class="target-tag-tool" id="target-tool"></div>
          <div class="target-hp"><div class="target-hp-fill" id="target-hp-fill"></div></div>
        </div>

        <!-- Waypoint Arrow to Nearest Damaged Tissue -->
        <div class="waypoint" id="waypoint">
          <div class="waypoint-arrow" id="waypoint-arrow"></div>
        </div>

        <!-- Slide-Out Study Info Drawer -->
        <aside class="info-drawer" id="info-drawer">
          <div id="drawer-body"></div>
        </aside>

        <!-- Center Notification Toast -->
        <div class="toast" id="toast"></div>

        <!-- Compact Flight Keys Hint -->
        <div class="mini-controls">
          WASD / Arrows: Fly · Q/E: Up/Down<br />
          Drag: Look · Space / Click: Heal
        </div>

        <!-- Bottom-Center Tool Dock -->
        <div class="dock">
          ${toolButtonsHtml}
          <div class="dock-sep"></div>
          <button class="dock-btn fire-btn" id="btn-fire" title="Hold to fire healing beam">Heal Beam</button>
          <button class="dock-btn" id="btn-next" title="Autopilot to nearest damaged tissue (F)">
            <span class="key">F</span>
            <span>Locate Damage</span>
          </button>
          <div class="dock-sep"></div>
          <button class="dock-btn" id="btn-info" title="Toggle Study Info & Quiz (I)">
            <span class="key">I</span>
            <span>Study</span>
          </button>
          <button class="dock-btn" id="btn-cam" title="Toggle 3rd-Person / Cockpit (V)">
            <span class="key">V</span>
            <span>Chase</span>
          </button>
          <button class="dock-btn" id="btn-mute" title="Toggle Audio (M)">
            <span class="key">M</span>
            <span>Audio</span>
          </button>
        </div>
      </div>

      <!-- MISSION COMPLETE MODAL -->
      <div class="victory-modal" id="victory-modal">
        <div class="victory-card">
          <div class="landing-badge" style="margin:0 auto"><span class="dot"></span> Mission Accomplished</div>
          <h2>Body 100% Restored!</h2>
          <p>
            Incredible piloting, Doctor! You navigated from the human mouth through all 9 internal systems and healed every single damaged tissue.
          </p>
          <div class="victory-stats">
            <div class="victory-stat"><strong id="vic-organs">9/9</strong><span>Organs</span></div>
            <div class="victory-stat"><strong id="vic-cured">27</strong><span>Cured</span></div>
            <div class="victory-stat"><strong id="vic-quiz">0/9</strong><span>Quiz Score</span></div>
          </div>
          <button class="landing-cta" id="btn-replay" style="margin-top:22px;width:100%;justify-content:center">
            <span>New Diagnosis &amp; Replay</span>
          </button>
        </div>
      </div>
    `;

    // Bind refs
    this.landingEl = this.q('#landing-overlay');
    this.activeEl = this.q('#hud-active');
    this.organDotEl = this.q('#organ-dot');
    this.organNameEl = this.q('#organ-name');
    this.organSystemEl = this.q('#organ-system');
    this.organHealthPctEl = this.q('#organ-hp-pct');
    this.organHealthFillEl = this.q('#organ-hp-fill');
    this.bodyHealthPctEl = this.q('#body-hp-pct');
    this.bodyHealthFillEl = this.q('#body-hp-fill');
    this.curedCountEl = this.q('#cured-count');
    this.mapCaptionEl = this.q('#map-caption');
    this.mapShipDot = this.root.querySelector('#map-ship-dot') as SVGCircleElement;

    this.crosshairEl = this.q('#crosshair');
    this.targetTagEl = this.q('#target-tag');
    this.targetTitleEl = this.q('#target-title');
    this.targetMedEl = this.q('#target-med');
    this.targetToolEl = this.q('#target-tool');
    this.targetHpFillEl = this.q('#target-hp-fill');

    this.waypointEl = this.q('#waypoint');
    this.waypointArrowEl = this.q('#waypoint-arrow');

    this.drawerEl = this.q('#info-drawer');
    this.drawerBodyEl = this.q('#drawer-body');
    this.toastEl = this.q('#toast');
    this.victoryEl = this.q('#victory-modal');
    this.victoryQuizScoreEl = this.q('#vic-quiz');
    this.victoryCuredEl = this.q('#vic-cured');

    this.camBtn = this.q('#btn-cam') as HTMLButtonElement;
    this.muteBtn = this.q('#btn-mute') as HTMLButtonElement;
    this.fireBtn = this.q('#btn-fire') as HTMLButtonElement;

    ORGANS.forEach((o) => {
      const circle = this.root.querySelector(`[data-node-circle="${o.id}"]`) as SVGCircleElement;
      if (circle) this.mapNodeCircles.set(o.id, circle);
    });

    TOOL_LIST.forEach((t) => {
      const btn = this.root.querySelector(`[data-tool="${t.id}"]`) as HTMLButtonElement;
      this.toolBtns.set(t.id, btn);
      btn.addEventListener('click', () => this.cb.onSelectTool(t.id));
    });

    // Events
    this.q('#btn-start').addEventListener('click', () => {
      this.landingEl.classList.add('hidden');
      this.activeEl.classList.add('visible');
      this.cb.onStart();
    });

    this.q('#btn-info').addEventListener('click', () => this.toggleInfoDrawer());
    this.q('#btn-next').addEventListener('click', () => this.cb.onNextAilment());
    this.camBtn.addEventListener('click', () => this.cb.onToggleCamera());
    this.muteBtn.addEventListener('click', () => this.cb.onToggleMute());
    this.q('#btn-replay').addEventListener('click', () => {
      this.victoryEl.classList.remove('visible');
      this.quizAnswered.clear();
      this.quizScore = 0;
      this.cb.onResetMission();
    });

    // Holdable Heal Beam button (touch/mouse accessibility)
    const startFire = (e: Event) => {
      e.preventDefault();
      this.fireBtn.classList.add('firing');
      this.cb.onFireChange(true);
    };
    const endFire = () => {
      this.fireBtn.classList.remove('firing');
      this.cb.onFireChange(false);
    };
    this.fireBtn.addEventListener('pointerdown', startFire);
    window.addEventListener('pointerup', endFire);
    this.fireBtn.addEventListener('pointerleave', endFire);

    // Body map clickable nodes
    this.root.querySelectorAll('.map-node').forEach((el) => {
      const oid = el.getAttribute('data-organ') as OrganId;
      const organ = ORGANS.find((o) => o.id === oid)!;
      el.addEventListener('mouseenter', () => {
        this.mapCaptionEl.textContent = organ.name;
      });
      el.addEventListener('mouseleave', () => {
        const cur = ORGANS.find((o) => o.id === this.currentOrganId);
        this.mapCaptionEl.textContent = cur?.name ?? '';
      });
      el.addEventListener('click', () => this.cb.onJumpToOrgan(oid));
    });
  }

  private q(sel: string): HTMLElement {
    return this.root.querySelector(sel) as HTMLElement;
  }

  setActiveTool(tool: ToolId) {
    this.toolBtns.forEach((btn, id) => {
      btn.classList.toggle('active', id === tool);
    });
  }

  setCameraLabel(isFirstPerson: boolean) {
    const label = this.camBtn.querySelector('span:last-child');
    if (label) label.textContent = isFirstPerson ? 'Cockpit' : 'Chase';
  }

  setMutedLabel(muted: boolean) {
    const label = this.muteBtn.querySelector('span:last-child');
    if (label) label.textContent = muted ? 'Muted' : 'Audio';
  }

  toggleInfoDrawer(forceState?: boolean) {
    this.drawerOpen = forceState ?? !this.drawerOpen;
    this.drawerEl.classList.toggle('open', this.drawerOpen);
    if (this.drawerOpen) {
      this.renderOrganDrawer(this.currentOrganId, this.lastAilments);
    }
  }

  private lastAilments: AilmentRuntime[] = [];

  setCurrentOrgan(organ: OrganSpec, ailments: AilmentRuntime[], showEntryToast = true) {
    const changed = organ.id !== this.currentOrganId;
    this.currentOrganId = organ.id;
    this.lastAilments = ailments;

    this.organNameEl.textContent = organ.name;
    this.organSystemEl.textContent = organ.system;
    this.organDotEl.style.background = organ.accent;
    this.organDotEl.style.boxShadow = `0 0 12px ${organ.accent}`;
    this.mapCaptionEl.textContent = organ.name;

    this.mapShipDot.setAttribute('cx', String(organ.mapPos[0]));
    this.mapShipDot.setAttribute('cy', String(organ.mapPos[1]));

    if (changed && showEntryToast) {
      this.showToast(`Entered ${organ.name}`, organ.shortDesc);
    }
    if (this.drawerOpen) {
      this.renderOrganDrawer(organ.id, ailments);
    }
  }

  showToast(title: string, subtitle?: string, duration = 2.8) {
    this.toastEl.innerHTML = subtitle ? `${title}<small>${subtitle}</small>` : title;
    this.toastEl.classList.add('visible');
    this.toastTimer = duration;
  }

  updateStats(ailments: AilmentRuntime[], dt: number) {
    this.lastAilments = ailments;
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.remove('visible');
      }
    }

    const total = ailments.length;
    let cured = 0;
    let curTotalHp = 0;
    let curMaxHp = 0;
    let bodyHp = 0;
    let bodyMaxHp = 0;

    const organHp = new Map<OrganId, [number, number]>();
    for (const o of ORGANS) organHp.set(o.id, [0, 0]);

    for (const a of ailments) {
      if (a.cured) cured++;
      const healed = a.spec.maxHp - a.hp;
      bodyHp += healed;
      bodyMaxHp += a.spec.maxHp;

      const entry = organHp.get(a.spec.organId)!;
      entry[0] += healed;
      entry[1] += a.spec.maxHp;

      if (a.spec.organId === this.currentOrganId) {
        curTotalHp += healed;
        curMaxHp += a.spec.maxHp;
      }
    }

    const organPct = curMaxHp > 0 ? Math.round((curTotalHp / curMaxHp) * 100) : 100;
    const bodyPct = bodyMaxHp > 0 ? Math.round((bodyHp / bodyMaxHp) * 100) : 100;

    this.curedCountEl.textContent = `${cured}/${total} CURED`;
    this.organHealthPctEl.textContent = `${organPct}%`;
    this.organHealthFillEl.style.width = `${organPct}%`;
    this.organHealthFillEl.style.background =
      organPct === 100 ? '#34d399' : organPct > 45 ? '#fbbf24' : '#fb7185';

    this.bodyHealthPctEl.textContent = `${bodyPct}%`;
    this.bodyHealthFillEl.style.width = `${bodyPct}%`;
    this.bodyHealthFillEl.style.background =
      bodyPct === 100 ? '#34d399' : 'linear-gradient(90deg, #38bdf8, #34d399)';

    // Color X-Ray body map nodes by live health status
    for (const o of ORGANS) {
      const circle = this.mapNodeCircles.get(o.id);
      if (!circle) continue;
      const [h, m] = organHp.get(o.id)!;
      const ratio = m > 0 ? h / m : 1;
      const fill = ratio >= 1 ? '#34d399' : o.id === this.currentOrganId ? '#38bdf8' : o.accent;
      circle.setAttribute('fill', fill);
      circle.setAttribute('r', o.id === this.currentOrganId ? '7.6' : '5.8');
    }
  }

  refreshDrawerIfOpen() {
    if (this.drawerOpen) {
      this.renderOrganDrawer(this.currentOrganId, this.lastAilments);
    }
  }

  updateReticle(
    target: AilmentRuntime | null,
    screenX: number,
    screenY: number,
    activeTool: ToolId
  ) {
    this.crosshairEl.classList.toggle('locked', target !== null);
    if (!target) {
      this.targetTagEl.classList.remove('visible');
      return;
    }

    const recTool = TOOLS[target.spec.tool];
    const match = activeTool === target.spec.tool;
    this.targetTagEl.classList.add('visible');
    this.targetTagEl.style.left = `${Math.max(120, Math.min(window.innerWidth - 120, screenX))}px`;
    this.targetTagEl.style.top = `${Math.max(120, Math.min(window.innerHeight - 130, screenY))}px`;

    this.targetTitleEl.textContent = target.spec.name;
    this.targetMedEl.textContent = target.spec.medicalTerm;
    this.targetToolEl.style.color = recTool.color;
    this.targetToolEl.textContent = match
      ? `✓ BEST TOOL: [${recTool.key}] ${recTool.shortName}`
      : `TIP: Press [${recTool.key}] ${recTool.shortName}`;

    const dmgPct = Math.round((target.hp / target.spec.maxHp) * 100);
    const healedPct = 100 - dmgPct;
    this.targetHpFillEl.style.width = `${healedPct}%`;
    this.targetMedEl.textContent = `${target.spec.medicalTerm} · ${healedPct}% healed`;
  }

  updateWaypoint(visible: boolean, angleRad: number, distance: number) {
    this.waypointEl.classList.toggle('visible', visible);
    if (!visible) return;
    const radius = Math.min(window.innerWidth, window.innerHeight) * 0.34;
    const x = Math.cos(angleRad) * radius;
    const y = Math.sin(angleRad) * radius;
    this.waypointEl.style.transform = `translate(${x}px, ${y}px)`;
    this.waypointArrowEl.style.transform = `rotate(${angleRad + Math.PI / 4}rad)`;
    void distance;
  }

  showVictory(totalCured: number) {
    this.victoryCuredEl.textContent = String(totalCured);
    this.victoryQuizScoreEl.textContent = `${this.quizScore}/${ORGANS.length}`;
    this.victoryEl.classList.add('visible');
  }

  private renderOrganDrawer(organId: OrganId, ailments: AilmentRuntime[]) {
    const organ = ORGANS.find((o) => o.id === organId)!;
    const organAilments = ailments.filter((a) => a.spec.organId === organId);
    const prevChoice = this.quizAnswered.get(organId);

    this.drawerBodyEl.innerHTML = `
      <div class="drawer-header">
        <div>
          <div class="drawer-system" style="color:${organ.accent}">${organ.system}</div>
          <div class="drawer-title">${organ.name}</div>
        </div>
        <button class="close-btn" id="drawer-close" aria-label="Close study panel">×</button>
      </div>

      <div class="drawer-section">
        <h4>How It Works</h4>
        <p class="drawer-overview">${organ.overview}</p>
      </div>

      <div class="drawer-section">
        <h4>Key Vital Facts</h4>
        <div class="fact-grid">
          ${organ.facts.map((f) => `<div class="fact-box"><div class="lbl">${f.label}</div><div class="val">${f.value}</div></div>`).join('')}
        </div>
      </div>

      <div class="drawer-section">
        <h4>Repair Missions Inside</h4>
        ${organAilments
          .map((a) => {
            const t = TOOLS[a.spec.tool];
            return `
            <div class="ailment-list-item ${a.cured ? 'cured' : ''}">
              <span>${a.cured ? '✓' : '●'} ${a.spec.name}</span>
              <span class="pill" style="background:${a.cured ? 'rgba(52,211,153,0.2)' : 'rgba(255,255,255,0.09)'};color:${a.cured ? '#34d399' : t.color}">
                ${a.cured ? 'Healed' : `[${t.key}] ${t.shortName}`}
              </span>
            </div>`;
          })
          .join('')}
      </div>

      <div class="drawer-section">
        <h4>Key Anatomical Parts</h4>
        ${organ.parts
          .map(
            (p) => `
            <div class="part-item" style="border-left-color:${organ.accent}">
              <strong>${p.name}</strong>
              <span>${p.role}</span>
            </div>`
          )
          .join('')}
      </div>

      <div class="drawer-section">
        <h4>Quick Study Check</h4>
        <div class="quiz-box">
          <div class="quiz-q">${organ.quiz.question}</div>
          ${organ.quiz.options
            .map((opt, idx) => {
              let cls = 'quiz-opt';
              if (prevChoice !== undefined) {
                if (idx === organ.quiz.correctIndex) cls += ' correct';
                else if (idx === prevChoice) cls += ' wrong';
              }
              return `<button class="${cls}" data-quiz-idx="${idx}" ${prevChoice !== undefined ? 'disabled' : ''}>${opt}</button>`;
            })
            .join('')}
          ${prevChoice !== undefined ? `<div class="quiz-exp">${organ.quiz.explanation}</div>` : ''}
        </div>
      </div>
    `;

    this.drawerBodyEl.querySelector('#drawer-close')?.addEventListener('click', () => {
      this.toggleInfoDrawer(false);
    });

    this.drawerBodyEl.querySelectorAll('[data-quiz-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-quiz-idx'));
        if (this.quizAnswered.has(organId)) return;
        this.quizAnswered.set(organId, idx);
        const correct = idx === organ.quiz.correctIndex;
        if (correct) this.quizScore++;
        this.cb.onQuizAnswer(organId, correct);
        this.renderOrganDrawer(organId, this.lastAilments);
        const expEl = this.drawerBodyEl.querySelector('.quiz-exp');
        expEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }
}
