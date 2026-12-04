<script setup>
import { computed, ref } from 'vue'
import GameCard from '../components/GameCard.vue'
import { games } from '../data/games'
import { localizeGame, t } from '../lib/i18n'
import { stats, winRate } from '../lib/stats'
import { sfx } from '../lib/audio'

const emit = defineEmits(['open'])

const categoryKeys = ['全部', '棋类', '牌类', '休闲', '益智']
const activeCategory = ref('全部')
const localizedGames = computed(() => games.map(localizeGame))
const filteredGames = computed(() => {
  if (activeCategory.value === '全部') return localizedGames.value
  return localizedGames.value.filter((game) => (game.categoryKey || game.category) === activeCategory.value)
})
const categoryOptions = computed(() =>
  categoryKeys.map((key) => ({
    key,
    label: key === '全部' ? t('home.all') : t(`category.${key}`),
    count: key === '全部' ? localizedGames.value.length : localizedGames.value.filter((game) => (game.categoryKey || game.category) === key).length,
  })),
)
const featured = computed(() => localizedGames.value.find((game) => game.id === 'xiangqi'))
const totalLabel = computed(() => String(stats.totalPlays).padStart(2, '0'))
const winLabel = computed(() => (stats.totalPlays ? `${winRate.value}%` : '—'))

function selectCategory(category) {
  if (activeCategory.value === category) return
  activeCategory.value = category
  sfx('tick')
}

function open(id) {
  sfx('click')
  emit('open', id)
}

function randomGame() {
  const pool = localizedGames.value.filter((game) => game.id !== 'xiangqi')
  const game = pool[Math.floor(Math.random() * pool.length)]
  open(game.id)
}
</script>

<template>
  <main class="hall">
    <section class="masthead">
      <div class="masthead-copy">
        <span class="eyebrow">A QUIET ARCADE FOR ONE</span>
        <h1>{{ t('home.title') }}<em>{{ t('home.titleAccent') }}</em></h1>
        <p>{{ t('home.subtitle') }}</p>
      </div>

      <div class="masthead-side">
        <div class="quick-stats">
          <div class="qs">
            <strong>{{ totalLabel }}</strong>
            <span>{{ t('home.total') }}</span>
          </div>
          <div class="qs">
            <strong>{{ winLabel }}</strong>
            <span>{{ t('home.winRate') }}</span>
          </div>
        </div>
        <button class="random-btn" type="button" @click="randomGame">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect x="2.8" y="2.8" width="14.4" height="14.4" rx="3.6" stroke="currentColor" stroke-width="1.2" />
            <circle cx="7.1" cy="7.1" r="1.1" fill="currentColor" />
            <circle cx="12.9" cy="7.1" r="1.1" fill="currentColor" />
            <circle cx="7.1" cy="12.9" r="1.1" fill="currentColor" />
            <circle cx="12.9" cy="12.9" r="1.1" fill="currentColor" />
            <circle cx="10" cy="10" r="1.1" fill="currentColor" />
          </svg>
          <span>{{ t('home.random') }}</span>
        </button>
      </div>
    </section>

    <section class="hero" @click="open(featured.id)">
      <div class="hero-text">
        <span class="hero-kicker"><i></i>{{ t('home.featured') }}</span>
        <h2>{{ t('home.featuredTitle') }}<br /><span>{{ t('home.featuredTitleAccent') }}</span></h2>
        <p>{{ t('home.featuredDesc') }}</p>
        <div class="hero-actions">
          <button class="btn btn-primary" type="button" @click.stop="open(featured.id)">
            {{ t('home.play') }}
            <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M3.5 9h10M9.5 5 14 9l-4.5 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <button class="btn hero-ghost" type="button" @click.stop="randomGame">
            <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M3 5.5h2.2c2.5 0 2.5 7 5 7H15M13 10.5l2.5 2-2.5 2M3 12.5h2.2c.9 0 1.5-.8 2.1-1.8M15 5.5h-4.8c-.8 0-1.4.6-1.9 1.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {{ t('home.another') }}
          </button>
        </div>
        <div class="hero-meta">
          <span>{{ featured.en }}</span>
          <span>{{ featured.players }}</span>
          <span>{{ t('home.lanMeta') }}</span>
          <span>{{ featured.duration }}</span>
        </div>
      </div>

      <div class="hero-visual" aria-hidden="true">
        <div class="hero-glow"></div>
        <div class="board-scene">
          <div class="board">
            <span class="board-caption">楚 河 · 汉 界</span>
            <div class="board-grid"></div>
            <div class="board-palace palace-top"></div>
            <div class="board-palace palace-bottom"></div>
            <span class="xp xp-black" style="left: 50%; top: 21%">将</span>
            <span class="xp xp-black" style="left: 16%; top: 21%">车</span>
            <span class="xp xp-black" style="left: 83%; top: 21%">马</span>
            <span class="xp xp-red" style="left: 50%; top: 78%">帅</span>
            <span class="xp xp-red" style="left: 16%; top: 78%">车</span>
            <span class="xp xp-red" style="left: 66%; top: 58%">炮</span>
            <span class="xp xp-red" style="left: 34%; top: 58%">马</span>
            <span class="xp xp-black small" style="left: 66%; top: 36%">卒</span>
            <span class="xp xp-red small" style="left: 34%; top: 66%">兵</span>
          </div>
          <div class="hero-chip chip-ai"><i></i>{{ t('home.chipAI') }}</div>
          <div class="hero-chip chip-rule">{{ t('home.chipRules') }}</div>
        </div>
        <div class="hero-ring ring-one"></div>
        <div class="hero-ring ring-two"></div>
        <div class="hero-watermark">弈</div>
      </div>
    </section>

    <section class="library">
      <div class="library-head">
        <div class="library-title">
          <span class="eyebrow">THE LIBRARY</span>
          <h2>{{ t('home.library') }}</h2>
          <span class="library-count">{{ filteredGames.length }} {{ t('home.librarySub') }}</span>
        </div>
        <div class="filters" role="tablist" :aria-label="t('home.library')">
          <button
            v-for="item in categoryOptions"
            :key="item.key"
            type="button"
            class="filter"
            :class="{ active: activeCategory === item.key }"
            role="tab"
            :aria-selected="activeCategory === item.key"
            @click="selectCategory(item.key)"
          >
            {{ item.label }}
            <span v-if="item.key === '全部'">{{ item.count }}</span>
          </button>
        </div>
      </div>

      <TransitionGroup name="cards" tag="div" class="card-grid">
        <GameCard
          v-for="(game, index) in filteredGames"
          :key="game.id"
          :game="game"
          :index="localizedGames.findIndex((item) => item.id === game.id)"
          @open="open"
        />
        <article v-if="activeCategory === '全部'" class="coming-card" :aria-label="t('home.coming')">
          <div class="coming-inner">
            <span class="coming-plus">+</span>
            <span class="eyebrow">IN PROGRESS</span>
            <h3>{{ t('home.coming') }}</h3>
            <p>{{ t('home.comingDesc') }}</p>
            <span class="coming-tag">{{ t('home.comingTags') }}</span>
          </div>
          <span class="coming-watermark">{{ t('home.comingWatermark') }}</span>
        </article>
      </TransitionGroup>
    </section>

    <footer class="hall-footer">
      <div class="footer-line"></div>
      <div class="footer-content">
        <span class="footer-brand">弈间 <i>YIJIAN</i></span>
        <span class="footer-note">{{ t('home.footerNote') }}</span>
        <span class="footer-build">ELECTRON · VUE 3</span>
      </div>
    </footer>
  </main>
</template>

<style scoped>
.hall {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 48px 23px;
}

.masthead {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 40px;
  padding: 44px 0 30px;
}

.masthead-copy .eyebrow {
  margin-bottom: 13px;
}

.masthead-copy h1 {
  color: var(--text);
  font-size: calc((clamp(34px, 4vw, 48px)) * var(--text-scale, 1));
  font-weight: 500;
  line-height: 1.18;
  letter-spacing: 0.04em;
}

.masthead-copy h1 em {
  color: var(--jade);
  font-style: normal;
}

.masthead-copy p {
  max-width: 490px;
  margin-top: 12px;
  color: var(--muted);
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.9;
  letter-spacing: 0.03em;
}

.masthead-side {
  display: flex;
  align-items: center;
  gap: 28px;
  padding-bottom: 4px;
  flex: 0 0 auto;
}

.quick-stats {
  display: flex;
  align-items: center;
  gap: 0;
}

.qs {
  min-width: 82px;
  padding: 0 19px;
  border-left: 1px solid var(--line);
  text-align: center;
}

.qs:first-child {
  border-left: 0;
  padding-left: 0;
}

.qs strong {
  display: block;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: calc((22px) * var(--text-scale, 1));
  font-weight: 400;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.qs span {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.14em;
}

.random-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 15px;
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  border-radius: 8px;
  background: rgba(var(--accent-rgb), 0.055);
  color: var(--jade-bright);
  font-size: calc((11px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: 0.2s;
}

.random-btn svg {
  width: 16px;
  height: 16px;
}

.random-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.11);
  color: var(--jade);
}

.hero {
  position: relative;
  display: grid;
  grid-template-columns: 1.06fr 0.94fr;
  min-height: 310px;
  overflow: hidden;
  border: 1px solid rgba(226, 185, 111, 0.17);
  border-radius: 26px;
  background: var(--hero-bg);
  cursor: pointer;
  isolation: isolate;
  transition: border-color 0.35s, box-shadow 0.35s;
}

.hero::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background-image:
    linear-gradient(rgba(var(--gold-rgb), 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(var(--gold-rgb), 0.045) 1px, transparent 1px);
  background-size: 56px 56px;
  mask-image: linear-gradient(90deg, #000, transparent 75%);
}

.hero:hover {
  border-color: rgba(226, 185, 111, 0.3);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.28);
}

.hero-text {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 38px 18px 34px 44px;
}

.hero-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 15px;
  color: var(--gold);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.2em;
}

.hero-kicker i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--gold);
  box-shadow: 0 0 8px rgba(var(--gold-rgb), 0.8);
}

.hero-text h2 {
  color: #f1ead9;
  font-size: calc((clamp(31px, 3.5vw, 44px)) * var(--text-scale, 1));
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: 0.05em;
}

.hero-text h2 span {
  color: var(--gold);
}

.hero-text > p {
  max-width: 420px;
  margin-top: 13px;
  color: #9a9c8c;
  font-size: calc((12px) * var(--text-scale, 1));
  line-height: 1.85;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 22px;
}

.hero-actions .btn {
  height: 40px;
}

.hero-ghost {
  border-color: rgba(226, 185, 111, 0.19);
  background: rgba(226, 185, 111, 0.035);
  color: #c5b99b;
}

.hero-ghost:hover {
  border-color: rgba(226, 185, 111, 0.35);
  background: rgba(226, 185, 111, 0.08);
  color: #efe3c7;
}

.hero-meta {
  display: flex;
  align-items: center;
  gap: 0;
  margin-top: 23px;
  color: #6f7567;
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.13em;
}

.hero-meta span + span::before {
  content: "·";
  margin: 0 10px;
  color: #4b5147;
}

.hero-visual {
  position: relative;
  min-height: 310px;
}

.hero-glow {
  position: absolute;
  top: 42%;
  left: 52%;
  width: 240px;
  height: 240px;
  border-radius: 50%;
  background: rgba(var(--gold-rgb), 0.14);
  filter: blur(70px);
}

.board-scene {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 350px;
  height: 260px;
  transform: translate(-48%, -50%) perspective(1100px) rotateY(-13deg) rotateX(8deg) rotateZ(-2deg);
  transition: transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.hero:hover .board-scene {
  transform: translate(-48%, -51%) perspective(1100px) rotateY(-8deg) rotateX(5deg) rotateZ(-1deg) scale(1.015);
}

.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border: 1px solid rgba(228, 194, 129, 0.32);
  border-radius: 13px;
  background:
    radial-gradient(240px 180px at 40% 20%, rgba(var(--gold-rgb), 0.12), transparent 70%),
    linear-gradient(145deg, #223026, #16221b 48%, #1e2a20);
  box-shadow:
    inset 0 0 50px rgba(0, 0, 0, 0.28),
    0 30px 55px rgba(0, 0, 0, 0.4);
}

.board::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, rgba(255, 255, 255, 0.055), transparent 35%, transparent 65%, rgba(0, 0, 0, 0.2));
  pointer-events: none;
}

.board-grid {
  position: absolute;
  inset: 24px 26px;
  background-image:
    repeating-linear-gradient(to right, rgba(222, 190, 126, 0.22) 0 1px, transparent 1px 37px),
    repeating-linear-gradient(to bottom, rgba(222, 190, 126, 0.22) 0 1px, transparent 1px 26px);
}

.board-caption {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 1;
  transform: translate(-50%, -50%) rotate(0deg);
  color: rgba(222, 190, 126, 0.38);
  font-family: var(--font-display);
  font-size: calc((12px) * var(--text-scale, 1));
  letter-spacing: 0.28em;
  white-space: nowrap;
}

.board-palace {
  position: absolute;
  left: 50%;
  z-index: 1;
  width: 111px;
  height: 78px;
  transform: translateX(-50%);
  border: 1px solid rgba(222, 190, 126, 0.17);
  background:
    linear-gradient(to bottom right, transparent calc(50% - 0.5px), rgba(222, 190, 126, 0.15) 50%, transparent calc(50% + 0.5px)),
    linear-gradient(to bottom left, transparent calc(50% - 0.5px), rgba(222, 190, 126, 0.15) 50%, transparent calc(50% + 0.5px));
}

.palace-top {
  top: 24px;
}

.palace-bottom {
  bottom: 24px;
}

.xp {
  position: absolute;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  font-family: var(--font-display);
  font-size: calc((18px) * var(--text-scale, 1));
  line-height: 1;
  box-shadow: 0 5px 12px rgba(0, 0, 0, 0.4);
}

.xp-red {
  border: 1px solid #a94d41;
  background: radial-gradient(circle at 32% 26%, #f2e7cf, #d9c8a8 70%, #bca984);
  color: #a33f34;
}

.xp-black {
  border: 1px solid #8d774f;
  background: radial-gradient(circle at 32% 26%, #3a3b2e, #1b1d16 70%, #10120d);
  color: #d6bd85;
}

.xp.small {
  width: 31px;
  height: 31px;
  font-size: calc((14px) * var(--text-scale, 1));
  opacity: 0.9;
}

.hero-chip {
  position: absolute;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid rgba(226, 185, 111, 0.22);
  border-radius: 6px;
  background: rgba(13, 20, 16, 0.82);
  color: #c8b88f;
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(8px);
}

.hero-chip i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--jade);
}

.chip-ai {
  top: 12px;
  right: 18px;
  animation: bob 5s ease-in-out infinite;
}

.chip-rule {
  bottom: 13px;
  left: 8px;
  animation: bob 6.4s ease-in-out infinite 0.8s;
}

@keyframes bob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-5px);
  }
}

.hero-ring {
  position: absolute;
  border: 1px solid rgba(226, 185, 111, 0.1);
  border-radius: 50%;
}

.ring-one {
  top: -85px;
  right: -40px;
  width: 350px;
  height: 350px;
}

.ring-two {
  bottom: -160px;
  left: 0;
  width: 300px;
  height: 300px;
}

.hero-watermark {
  position: absolute;
  top: -34px;
  right: 5px;
  z-index: 0;
  color: rgba(226, 185, 111, 0.035);
  font-family: var(--font-display);
  font-size: 240px;
  line-height: 1;
  pointer-events: none;
}

.library {
  padding-top: 35px;
}

.library-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 18px;
}

.library-title {
  display: flex;
  align-items: baseline;
  gap: 14px;
}

.library-title .eyebrow {
  align-self: center;
  font-size: calc((8px) * var(--text-scale, 1));
}

.library-title h2 {
  color: var(--text);
  font-size: calc((27px) * var(--text-scale, 1));
  font-weight: 500;
  letter-spacing: 0.09em;
}

.library-count {
  color: var(--faint);
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.filters {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.018);
}

.filter {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: calc((10px) * var(--text-scale, 1));
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: 0.2s;
}

.filter:hover {
  color: var(--text-soft);
}

.filter.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--jade);
}

.filter span {
  color: var(--faint);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
}

.filter.active span {
  color: rgba(var(--accent-rgb), 0.55);
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.coming-card {
  position: relative;
  min-height: 330px;
  overflow: hidden;
  border: 1px dashed rgba(var(--line-rgb), 0.12);
  border-radius: 18px;
  background:
    radial-gradient(220px 180px at 80% 90%, rgba(var(--accent-rgb), 0.04), transparent 70%),
    rgba(255, 255, 255, 0.012);
}

.coming-inner {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  height: 100%;
  padding: 30px;
}

.coming-plus {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  margin-bottom: 22px;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: 50%;
  color: rgba(var(--accent-rgb), 0.5);
  font-family: var(--font-mono);
  font-size: calc((19px) * var(--text-scale, 1));
  font-weight: 300;
}

.coming-inner .eyebrow {
  color: rgba(var(--accent-rgb), 0.4);
  font-size: calc((8px) * var(--text-scale, 1));
}

.coming-inner h3 {
  margin-top: 7px;
  color: rgba(233, 240, 233, 0.45);
  font-size: calc((20px) * var(--text-scale, 1));
  font-weight: 500;
}

.coming-inner p {
  margin-top: 7px;
  color: rgba(138, 153, 143, 0.45);
  font-size: calc((10px) * var(--text-scale, 1));
  line-height: 1.8;
}

.coming-tag {
  margin-top: 22px;
  color: rgba(98, 113, 104, 0.5);
  font-family: var(--font-mono);
  font-size: calc((8px) * var(--text-scale, 1));
  letter-spacing: 0.1em;
}

.coming-watermark {
  position: absolute;
  right: -16px;
  bottom: -24px;
  color: rgba(var(--line-rgb), 0.023);
  font-family: var(--font-display);
  font-size: 84px;
  letter-spacing: 0.08em;
  writing-mode: vertical-rl;
  pointer-events: none;
}

.cards-enter-active,
.cards-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.cards-enter-from,
.cards-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.98);
}

.cards-move {
  transition: transform 0.3s ease;
}

.hall-footer {
  margin-top: 44px;
}

.footer-line {
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--line-rgb), 0.1) 15%, rgba(var(--line-rgb), 0.1) 85%, transparent);
}

.footer-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 17px 2px 0;
  color: #526157;
  font-size: calc((9px) * var(--text-scale, 1));
  letter-spacing: 0.08em;
}

.footer-brand {
  color: #6e7e73;
  font-family: var(--font-display);
  font-size: calc((12px) * var(--text-scale, 1));
  letter-spacing: 0.15em;
}

.footer-brand i {
  margin-left: 6px;
  color: #47554c;
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  font-style: normal;
  letter-spacing: 0.12em;
}

.footer-build {
  font-family: var(--font-mono);
  font-size: calc((7px) * var(--text-scale, 1));
  letter-spacing: 0.16em;
  color: #3f4c44;
}

@media (max-width: 1120px) {
  .hall {
    padding: 0 34px 22px;
  }

  .card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .coming-card {
    min-height: 320px;
  }

  .hero {
    grid-template-columns: 1fr 0.8fr;
  }

  .board-scene {
    transform: translate(-46%, -50%) scale(0.88) perspective(1100px) rotateY(-13deg) rotateX(8deg) rotateZ(-2deg);
  }

  .hero:hover .board-scene {
    transform: translate(-46%, -51%) scale(0.9) perspective(1100px) rotateY(-8deg) rotateX(5deg) rotateZ(-1deg);
  }
}

@media (max-width: 900px) {
  .masthead {
    align-items: flex-start;
    flex-direction: column;
    gap: 22px;
    padding-top: 32px;
  }

  .masthead-side {
    width: 100%;
    justify-content: space-between;
    flex-wrap: wrap;
  }

  .masthead-copy {
    width: 100%;
  }

  .hero {
    grid-template-columns: 1fr;
    min-height: 0;
  }

  .hero-text {
    padding: 34px 32px 28px;
  }

  .hero-visual {
    min-height: 250px;
    margin-top: -10px;
  }

  .board-scene {
    transform: translate(-50%, -50%) scale(0.82) perspective(1100px) rotateY(-10deg) rotateX(6deg) rotateZ(-2deg);
  }

  .hero:hover .board-scene {
    transform: translate(-50%, -51%) scale(0.84) perspective(1100px) rotateY(-6deg) rotateX(4deg) rotateZ(-1deg);
  }

  .library-head {
    align-items: flex-start;
    flex-direction: column;
    gap: 13px;
  }
}

@media (max-width: 700px) {
  .hall {
    padding: 0 18px 18px;
  }

  .masthead-copy h1 {
    font-size: calc((34px) * var(--text-scale, 1));
  }

  .masthead-side {
    gap: 12px;
  }

  .qs {
    padding: 0 13px;
  }

  .card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .coming-card {
    min-height: 290px;
  }

  .filters {
    align-self: stretch;
    overflow-x: auto;
  }

  .filter {
    flex: 0 0 auto;
  }

  .footer-note {
    display: none;
  }
}

@media (max-width: 480px) {
  .card-grid {
    grid-template-columns: 1fr;
  }

  .random-btn span {
    display: none;
  }

  .random-btn {
    width: 38px;
    padding: 0;
    justify-content: center;
  }
}
</style>
