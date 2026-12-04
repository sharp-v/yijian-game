import { reactive } from 'vue'
import { categoryEnglish, gameEnglish } from '../data/games.en'

const STORAGE_KEY = 'yijian.locale.v1'

const messages = {
  zh: {
    'nav.hall': '大厅',
    'nav.local': '本地 / 联机',
    'nav.theme': '界面风格',
    'nav.settings': '设置',
    'nav.soundOn': '关闭音效',
    'nav.soundOff': '开启音效',
    'nav.backHall': '回到大厅',
    'home.eyebrow': 'A QUIET ARCADE FOR ONE',
    'home.title': '一室清风，',
    'home.titleAccent': '几局闲棋。',
    'home.subtitle': '二十二款小游戏，单机为主，也支持局域网 1v1、三人斗地主和四人麻将。落子、摸牌、消行，把一段时间慢慢用完。',
    'home.total': '累计对局',
    'home.winRate': '胜率',
    'home.random': '随机一局',
    'home.randomShort': '随机',
    'home.searchPlaceholder': '搜索游戏、标签或玩法',
    'home.searchClear': '清除搜索',
    'home.favorites': '收藏',
    'home.noResults': '没有找到匹配的游戏',
    'home.noResultsHint': '换个关键词，或清除收藏筛选后再试。',
    'home.clearFilters': '清除筛选',
    'home.showMore': '显示更多（还有 {n} 款）',
    'home.featured': '本周推荐 · FEATURED',
    'home.featuredTitle': '楚河汉界，',
    'home.featuredTitleAccent': '一局定乾坤。',
    'home.featuredDesc': '完整走子、将军与将死判定，三档 AI 陪你手谈。红方先行，也可以邀请朋友同屏对弈。',
    'home.play': '开始对弈',
    'home.another': '换一款',
    'home.lanMeta': '局域网 1v1 / 3–4 人',
    'home.chipAI': '三档 AI',
    'home.chipRules': '完整棋规',
    'home.library': '游戏库',
    'home.librarySub': '款 · 全部单机',
    'home.gamesUnit': '款游戏',
    'home.all': '全部',
    'category.棋类': '棋类',
    'category.牌类': '牌类',
    'category.休闲': '休闲',
    'category.益智': '益智',
    'home.coming': '下一间游戏室',
    'home.comingDesc': '更多小游戏正在慢慢打磨。先把眼下的这一局下完。',
    'home.comingTags': '麻将 · 跳棋 · 拼图',
    'home.comingWatermark': '未完待续',
    'home.footerNote': '单机或局域网运行 · 进度自动保存',
    'card.notPlayed': '尚未开局',
    'card.plays': '已对局 {n} 局',
    'card.open': '开始',
    'card.start': '开始{name}',
    'card.favorite': '收藏{name}',
    'card.unfavorite': '取消收藏{name}',
    'shell.back': '大厅',
    'shell.rules': '规则',
    'shell.local': '本机 / 局域网 / 房间码',
    'shell.saved': '对局数据自动保存在本地',
    'shell.rulesTitle': '{name} · 规则',
    'shell.rulesTip': '提示：随时可以点击顶部「规则」再次查看，对局不会中断。',
    'theme.title': '界面风格',
    'theme.intro': '切换会立即生效，正在进行的对局不会中断。',
    'theme.active': '使用中',
    'theme.done': '完成',
    'theme.note': '浅色宣纸主题更适合白天；墨玉、夜航和朱砂适合夜间对弈。',
    'theme.jade': '墨玉',
    'theme.night': '夜航',
    'theme.vermilion': '朱砂',
    'theme.paper': '宣纸',
    'theme.jadeDesc': '深青棋室，暖金点缀',
    'theme.nightDesc': '深蓝夜色，冷光如星',
    'theme.vermilionDesc': '暖红旧纸，灯下对弈',
    'theme.paperDesc': '浅米纸色，墨绿清雅',
    'settings.title': '设置',
    'settings.intro': '设置会立即生效，并保存在本机。',
    'settings.language': '界面语言',
    'settings.chinese': '中文',
    'settings.english': 'English',
    'settings.nickname': '联机昵称',
    'settings.nicknamePlaceholder': '2–12 个字符',
    'settings.nicknameSaved': '自动保存',
    'settings.nicknameHint': '下次联机自动带出；遇到同名玩家时，会显示（1）（2）区分。',
    'settings.display': '显示',
    'settings.uiScale': '界面缩放',
    'settings.textScale': '文字大小',
    'settings.uiHint': '整体放大按钮、棋盘和弹窗；手机上建议 110%–125%',
    'settings.textHint': '只放大文字，不改变布局；看小字吃力时可以调大',
    'settings.autoFullscreen': '进入对局时全屏',
    'settings.allowZoom': '允许双指缩放',
    'settings.gamepad': '手柄方向键 / 确认键',
    'settings.resetDisplay': '恢复默认大小',
    'settings.elderMode': '一键大字号 125% + 130%',
    'settings.sound': '声音',
    'settings.sfx': '音效音量',
    'settings.music': '背景音乐',
    'settings.musicOn': '关闭背景音乐',
    'settings.musicOff': '开启背景音乐',
    'settings.soundOn': '关闭音效',
    'settings.soundOff': '开启音效',
    'settings.sfxHint': '落子、按钮和结果提示音',
    'settings.musicHint': '低音量环境音乐，首次点击后自动开始',
    'settings.done': '完成',
    'settings.about': '关于与更新',
    'settings.currentVersion': '当前版本',
    'settings.checkUpdate': '检查更新',
    'settings.checking': '检查中…',
    'settings.latest': '已经是最新版本',
    'settings.newVersion': '发现新版本',
    'settings.download': '打开下载页',
    'settings.updateNote': '更新检查读取 GitHub 最新 Release；下载与安装仍需手动完成。',
    'result.again': '再来一局',
    'result.home': '返回大厅',
    'lan.title': '局域网联机',
  },
  en: {
    'nav.hall': 'Hall',
    'nav.local': 'Local / Online',
    'nav.theme': 'Appearance',
    'nav.settings': 'Settings',
    'nav.soundOn': 'Mute sound',
    'nav.soundOff': 'Enable sound',
    'nav.backHall': 'Back to hall',
    'home.eyebrow': 'A QUIET ARCADE FOR ONE',
    'home.title': 'A quiet room, ',
    'home.titleAccent': 'a few good games.',
    'home.subtitle': 'Twenty-two small games for solo play, plus LAN 1v1, three-player Dou Dizhu and four-player Mahjong. Place a stone, draw a tile, clear a line — take your time.',
    'home.total': 'Games played',
    'home.winRate': 'Win rate',
    'home.random': 'Random game',
    'home.randomShort': 'Random',
    'home.searchPlaceholder': 'Search games, tags or rules',
    'home.searchClear': 'Clear search',
    'home.favorites': 'Favorites',
    'home.noResults': 'No matching games',
    'home.noResultsHint': 'Try another keyword, or clear the favorites filter.',
    'home.clearFilters': 'Clear filters',
    'home.showMore': 'Show more ({n} left)',
    'home.featured': 'FEATURED THIS WEEK',
    'home.featuredTitle': 'Across the river,',
    'home.featuredTitleAccent': 'one game decides all.',
    'home.featuredDesc': 'Complete movement, check and checkmate rules with three AI levels. Red moves first, or invite a friend to play on the same screen.',
    'home.play': 'Play now',
    'home.another': 'Another',
    'home.lanMeta': 'LAN 1v1 / 3–4 players',
    'home.chipAI': '3 AI levels',
    'home.chipRules': 'Full rules',
    'home.library': 'Game library',
    'home.librarySub': 'games · all offline',
    'home.gamesUnit': 'games',
    'home.all': 'All',
    'category.棋类': 'Board',
    'category.牌类': 'Cards',
    'category.休闲': 'Casual',
    'category.益智': 'Puzzle',
    'home.coming': 'The next game room',
    'home.comingDesc': 'More small games are taking shape. Finish the round in front of you first.',
    'home.comingTags': 'Mahjong · Checkers · Puzzles',
    'home.comingWatermark': 'TO BE CONTINUED',
    'home.footerNote': 'Solo or LAN · progress saved locally',
    'card.notPlayed': 'Not played yet',
    'card.plays': '{n} plays',
    'card.open': 'Open',
    'card.start': 'Play {name}',
    'card.favorite': 'Favorite {name}',
    'card.unfavorite': 'Remove {name} from favorites',
    'shell.back': 'Hall',
    'shell.rules': 'Rules',
    'shell.local': 'Local / LAN / room code',
    'shell.saved': 'Game data is saved on this device',
    'shell.rulesTitle': '{name} · Rules',
    'shell.rulesTip': 'Tip: open Rules from the top bar at any time. Your game will not be interrupted.',
    'theme.title': 'Appearance',
    'theme.intro': 'Changes apply immediately and will not interrupt a game in progress.',
    'theme.active': 'Active',
    'theme.done': 'Done',
    'theme.note': 'Rice Paper is easier on the eyes in daylight; Ink Jade, Midnight and Cinnabar suit evening play.',
    'theme.jade': 'Ink Jade',
    'theme.night': 'Midnight',
    'theme.vermilion': 'Cinnabar',
    'theme.paper': 'Rice Paper',
    'theme.jadeDesc': 'Deep jade and warm gold',
    'theme.nightDesc': 'Navy night and cool starlight',
    'theme.vermilionDesc': 'Warm red paper under a lamp',
    'theme.paperDesc': 'Pale rice paper and ink green',
    'settings.title': 'Settings',
    'settings.intro': 'Changes apply immediately and are saved on this device.',
    'settings.language': 'Language',
    'settings.chinese': '中文',
    'settings.english': 'English',
    'settings.nickname': 'Online nickname',
    'settings.nicknamePlaceholder': '2–12 characters',
    'settings.nicknameSaved': 'Saved',
    'settings.nicknameHint': 'Loaded next time you play online. Duplicate names are shown with (1), (2) markers.',
    'settings.display': 'Display',
    'settings.uiScale': 'Interface scale',
    'settings.textScale': 'Text size',
    'settings.uiHint': 'Scales buttons, boards and dialogs together; 110%–125% works well on phones',
    'settings.textHint': 'Enlarges text only, without changing the layout',
    'settings.autoFullscreen': 'Fullscreen on game start',
    'settings.allowZoom': 'Allow pinch to zoom',
    'settings.gamepad': 'Gamepad D-pad / confirm',
    'settings.resetDisplay': 'Reset display size',
    'settings.elderMode': 'Large text preset 125% + 130%',
    'settings.sound': 'Sound',
    'settings.sfx': 'Sound effects',
    'settings.music': 'Background music',
    'settings.musicOn': 'Disable background music',
    'settings.musicOff': 'Enable background music',
    'settings.soundOn': 'Mute sound',
    'settings.soundOff': 'Enable sound',
    'settings.sfxHint': 'Stone placement, buttons and result cues',
    'settings.musicHint': 'Low-volume ambient music, starts after your first click',
    'settings.done': 'Done',
    'settings.about': 'About & updates',
    'settings.currentVersion': 'Current version',
    'settings.checkUpdate': 'Check for updates',
    'settings.checking': 'Checking…',
    'settings.latest': 'You are up to date',
    'settings.newVersion': 'New version available',
    'settings.download': 'Open download page',
    'settings.updateNote': 'Update check reads the latest GitHub Release; downloading and installing remain manual.',
    'result.again': 'Play again',
    'result.home': 'Back to hall',
    'lan.title': 'LAN play',
  },
}

function readStoredLocale() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}

export const localeState = reactive({
  locale: readStoredLocale(),
})

export function t(key, params = {}) {
  const table = messages[localeState.locale] || messages.zh
  let text = table[key] ?? messages.zh[key] ?? key
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, String(value))
  }
  return text
}

export function initLocale() {
  if (typeof document !== 'undefined') document.documentElement.lang = localeState.locale === 'en' ? 'en' : 'zh-CN'
}

export function setLocale(locale) {
  localeState.locale = locale === 'en' ? 'en' : 'zh'
  try {
    localStorage.setItem(STORAGE_KEY, localeState.locale)
  } catch {
    /* noop */
  }
  initLocale()
}

export function categoryLabel(category) {
  if (localeState.locale !== 'en') return category
  return categoryEnglish[category] || category
}

export function localizeGame(game) {
  if (!game || localeState.locale !== 'en') return game
  const english = gameEnglish[game.id]
  if (!english) return game
  return {
    ...game,
    name: english.name,
    category: categoryEnglish[game.category] || game.category,
    categoryKey: game.category,
    tagline: english.tagline,
    description: english.description,
    tags: english.tags,
    players: english.players,
    duration: english.duration,
    rules: english.rules,
  }
}
