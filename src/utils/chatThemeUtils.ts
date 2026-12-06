export type ChatThemeId = 'light' | 'midnight_aurora' | 'midnight' | 'forest' | 'aurora';

export const CHAT_THEME_STORAGE_KEY = 'nexora_chat_theme';
export const CHAT_THEME_CHANGE_EVENT = 'nexora:chat-theme-change';

export interface ChatThemeDefinition {
  id: ChatThemeId;
  name: string;
  subtitle: string;
  isDarkSurface: boolean;
  swatchSurfaceClass: string;
  swatchAccentClass: string;
  swatchRingClass: string;
  tokens: {
    shellBg: string;
    sidebarBg: string;
    sidebarBorder: string;
    sidebarHeading: string;
    sidebarSubtext: string;
    sidebarSectionBg: string;
    sidebarSectionBorder: string;
    sidebarItemActive: string;
    sidebarItemInactive: string;
    headerBg: string;
    headerBorder: string;
    headerTitle: string;
    headerSubtitle: string;
    headerButton: string;
    contextBarBg: string;
    contextBarBorder: string;
    contextSelect: string;
    tabStripBg: string;
    tabActive: string;
    tabInactive: string;
    threadBg: string;
    assistantBubble: string;
    assistantAvatar: string;
    userBubble: string;
    errorBubble: string;
    metaText: string;
    copyButton: string;
    followUpChip: string;
    loadingCard: string;
    composerBarBg: string;
    composerBarBorder: string;
    composerBox: string;
    composerInput: string;
    composerIconBtn: string;
    sendButton: string;
    primaryBadgeBtn: string;
    accentText: string;
    accentSoftBox: string;
    systemPill: string;
    replyQuoteMine: string;
    replyQuotePeer: string;
    attachmentCardMine: string;
    attachmentCardPeer: string;
    drawerBg: string;
    drawerBorder: string;
    drawerDivider: string;
    avatarRing: string;
    cardSurface: string;
    cardBorder: string;
    modalSurface: string;
    popoverBg: string;
    popoverBorder: string;
    popoverItemHover: string;
    popoverItemActive: string;
  };
}

export const CHAT_THEMES: readonly ChatThemeDefinition[] = [
  {
    id: 'light',
    name: 'Light',
    subtitle: 'Crisp studio workspace',
    isDarkSurface: false,
    swatchSurfaceClass: 'bg-white',
    swatchAccentClass: 'bg-indigo-600',
    swatchRingClass: 'border-slate-300',
    tokens: {
      shellBg: 'bg-white text-slate-900',
      sidebarBg: 'bg-slate-50 text-slate-900',
      sidebarBorder: 'border-slate-200',
      sidebarHeading: 'text-slate-900',
      sidebarSubtext: 'text-slate-500',
      sidebarSectionBg: 'bg-slate-100/80',
      sidebarSectionBorder: 'border-slate-200',
      sidebarItemActive: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
      sidebarItemInactive: 'text-slate-700 hover:bg-slate-100',
      headerBg: 'bg-white/95 text-slate-900 backdrop-blur-sm',
      headerBorder: 'border-slate-200',
      headerTitle: 'text-slate-900',
      headerSubtitle: 'text-slate-500',
      headerButton: 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200',
      contextBarBg: 'bg-slate-50',
      contextBarBorder: 'border-slate-200',
      contextSelect: 'bg-white border border-slate-200 text-slate-800',
      tabStripBg: 'bg-slate-100 border border-slate-200',
      tabActive: 'bg-indigo-600 text-white shadow-xs',
      tabInactive: 'text-slate-600 hover:text-slate-900',
      threadBg: 'bg-slate-50/70',
      assistantBubble: 'bg-white border border-slate-200 text-slate-800 shadow-xs',
      assistantAvatar: 'bg-gradient-to-tr from-purple-600 to-indigo-600 text-white',
      userBubble: 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/15',
      errorBubble: 'bg-amber-50 border border-amber-300 text-amber-950',
      metaText: 'text-slate-500',
      copyButton: 'text-slate-500 hover:text-slate-800',
      followUpChip: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200',
      loadingCard: 'bg-white border border-slate-200 text-slate-700',
      composerBarBg: 'bg-white',
      composerBarBorder: 'border-slate-200',
      composerBox: 'bg-slate-50 border border-slate-200 focus-within:border-indigo-500',
      composerInput: 'text-slate-900 placeholder:text-slate-400',
      composerIconBtn: 'text-slate-500 hover:text-indigo-600 hover:bg-slate-200/80',
      sendButton: 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:opacity-90 text-white shadow-md shadow-indigo-600/20',
      primaryBadgeBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
      accentText: 'text-indigo-700',
      accentSoftBox: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
      systemPill: 'bg-slate-200/80 border border-slate-300/70 text-slate-700',
      replyQuoteMine: 'bg-indigo-700/70 border-indigo-200 text-indigo-100',
      replyQuotePeer: 'bg-slate-100 border-indigo-500 text-slate-700',
      attachmentCardMine: 'bg-indigo-700/70 text-white hover:bg-indigo-700',
      attachmentCardPeer: 'bg-slate-100 text-slate-800 hover:bg-slate-200/80',
      drawerBg: 'bg-white text-slate-900',
      drawerBorder: 'border-slate-200',
      drawerDivider: 'divide-slate-100',
      avatarRing: 'ring-white',
      cardSurface: 'bg-white text-slate-900',
      cardBorder: 'border-slate-200',
      modalSurface: 'bg-white border border-slate-200 text-slate-900',
      popoverBg: 'bg-white text-slate-900',
      popoverBorder: 'border-slate-200',
      popoverItemHover: 'hover:bg-slate-100 text-slate-800',
      popoverItemActive: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
    },
  },
  {
    id: 'midnight_aurora',
    name: 'Midnight Aurora',
    subtitle: 'Deep navy glass, purple & cyan glow',
    isDarkSurface: true,
    swatchSurfaceClass: 'bg-[#050b21]',
    swatchAccentClass: 'bg-cyan-400',
    swatchRingClass: 'border-purple-500/70',
    tokens: {
      shellBg: 'bg-[#04091b] text-slate-100',
      sidebarBg: 'bg-[#060d26]/95 text-slate-100',
      sidebarBorder: 'border-purple-500/25',
      sidebarHeading: 'text-white',
      sidebarSubtext: 'text-cyan-300/75',
      sidebarSectionBg: 'bg-[#0b1538]/85',
      sidebarSectionBorder: 'border-purple-500/25',
      sidebarItemActive: 'bg-gradient-to-r from-purple-600/30 to-cyan-500/20 text-cyan-200 border border-cyan-400/40',
      sidebarItemInactive: 'text-slate-300 hover:bg-[#0e1b44]/85',
      headerBg: 'bg-[#07102b]/95 text-slate-100',
      headerBorder: 'border-cyan-400/20',
      headerTitle: 'text-white',
      headerSubtitle: 'text-cyan-200/75',
      headerButton: 'bg-[#0f1c45]/90 hover:bg-[#17285c] text-slate-100 border border-purple-500/30',
      contextBarBg: 'bg-[#070f29]/95',
      contextBarBorder: 'border-purple-500/20',
      contextSelect: 'bg-[#0c173a] border border-cyan-500/30 text-slate-100',
      tabStripBg: 'bg-[#0b1638] border border-purple-500/30',
      tabActive: 'bg-gradient-to-r from-purple-600 to-cyan-500 text-white shadow-sm',
      tabInactive: 'text-slate-300 hover:text-white',
      threadBg: 'bg-gradient-to-b from-[#04091b] via-[#071130] to-[#0b0f2c]',
      assistantBubble: 'bg-[#0b1536]/92 border border-purple-500/25 text-slate-100 shadow-lg shadow-cyan-950/30',
      assistantAvatar: 'bg-gradient-to-tr from-purple-600 via-violet-500 to-cyan-400 text-white shadow-md shadow-cyan-500/20',
      userBubble: 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-md shadow-purple-900/40',
      errorBubble: 'bg-amber-950/75 border border-amber-500/50 text-amber-100',
      metaText: 'text-slate-400',
      copyButton: 'text-slate-400 hover:text-cyan-300',
      followUpChip: 'bg-[#0f1d45]/90 hover:bg-[#16295e] text-cyan-200 border border-purple-400/35',
      loadingCard: 'bg-[#0b1536]/92 border border-cyan-400/25 text-cyan-100',
      composerBarBg: 'bg-[#060d26]/95',
      composerBarBorder: 'border-purple-500/25',
      composerBox: 'bg-[#0b1638]/90 border border-purple-500/35 focus-within:border-cyan-400',
      composerInput: 'text-slate-100 placeholder:text-slate-400',
      composerIconBtn: 'text-slate-300 hover:text-cyan-300 hover:bg-[#152454]',
      sendButton: 'bg-gradient-to-r from-purple-600 to-cyan-500 hover:opacity-95 text-white shadow-md shadow-cyan-500/20',
      primaryBadgeBtn: 'bg-gradient-to-r from-purple-600 to-cyan-500 hover:opacity-95 text-white',
      accentText: 'text-cyan-300',
      accentSoftBox: 'bg-purple-500/20 text-cyan-200 border border-cyan-400/35',
      systemPill: 'bg-[#0d193d] border border-purple-500/30 text-cyan-200',
      replyQuoteMine: 'bg-purple-800/75 border-cyan-300 text-cyan-100',
      replyQuotePeer: 'bg-[#11204c] border-cyan-400 text-slate-200',
      attachmentCardMine: 'bg-purple-800/80 text-white hover:bg-purple-800',
      attachmentCardPeer: 'bg-[#11204c] text-slate-100 hover:bg-[#172b63]',
      drawerBg: 'bg-[#07102b] text-slate-100',
      drawerBorder: 'border-purple-500/25',
      drawerDivider: 'divide-purple-500/20',
      avatarRing: 'ring-[#07102b]',
      cardSurface: 'bg-[#0b1536]/90 text-slate-100',
      cardBorder: 'border-purple-500/25',
      modalSurface: 'bg-[#081230] border border-cyan-400/30 text-slate-100',
      popoverBg: 'bg-[#081230] text-slate-100',
      popoverBorder: 'border-purple-500/35',
      popoverItemHover: 'hover:bg-[#13224d] text-slate-100',
      popoverItemActive: 'bg-purple-500/25 text-cyan-200 border border-cyan-400/45',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    subtitle: 'Deep low-glare obsidian slate',
    isDarkSurface: true,
    swatchSurfaceClass: 'bg-[#090E1A]',
    swatchAccentClass: 'bg-sky-400',
    swatchRingClass: 'border-slate-700',
    tokens: {
      shellBg: 'bg-[#090E1A] text-slate-100',
      sidebarBg: 'bg-[#060A14] text-slate-100',
      sidebarBorder: 'border-[#1E293B]',
      sidebarHeading: 'text-slate-100',
      sidebarSubtext: 'text-slate-400',
      sidebarSectionBg: 'bg-[#0D1424]',
      sidebarSectionBorder: 'border-[#1E293B]',
      sidebarItemActive: 'bg-indigo-500/20 text-sky-300 border border-sky-500/35',
      sidebarItemInactive: 'text-slate-300 hover:bg-[#131C31]',
      headerBg: 'bg-[#0D1526]/95 text-slate-100 backdrop-blur-sm',
      headerBorder: 'border-[#1E293B]',
      headerTitle: 'text-slate-100',
      headerSubtitle: 'text-slate-400',
      headerButton: 'bg-[#162036] hover:bg-[#1E2B47] text-slate-200 border border-[#283858]',
      contextBarBg: 'bg-[#0B1222]',
      contextBarBorder: 'border-[#1E293B]',
      contextSelect: 'bg-[#131D33] border border-[#283858] text-slate-100',
      tabStripBg: 'bg-[#131D33] border border-[#24324D]',
      tabActive: 'bg-indigo-600 text-white shadow-xs',
      tabInactive: 'text-slate-300 hover:text-white',
      threadBg: 'bg-[#090E1A]',
      assistantBubble: 'bg-[#131D33] border border-[#24324D] text-slate-100 shadow-sm',
      assistantAvatar: 'bg-gradient-to-tr from-indigo-500 to-sky-500 text-white',
      userBubble: 'bg-indigo-600 text-white shadow-md shadow-indigo-950/60',
      errorBubble: 'bg-amber-950/70 border border-amber-700 text-amber-100',
      metaText: 'text-slate-400',
      copyButton: 'text-slate-400 hover:text-slate-100',
      followUpChip: 'bg-[#16223B] hover:bg-[#1E2E4F] text-sky-300 border border-[#2B3F66]',
      loadingCard: 'bg-[#131D33] border border-[#24324D] text-slate-100',
      composerBarBg: 'bg-[#0D1526]',
      composerBarBorder: 'border-[#1E293B]',
      composerBox: 'bg-[#131D33] border border-[#283858] focus-within:border-sky-400',
      composerInput: 'text-slate-100 placeholder:text-slate-400',
      composerIconBtn: 'text-slate-400 hover:text-sky-300 hover:bg-[#1E2B47]',
      sendButton: 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-950/50',
      primaryBadgeBtn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
      accentText: 'text-sky-300',
      accentSoftBox: 'bg-indigo-500/20 text-sky-300 border border-sky-500/35',
      systemPill: 'bg-[#131D33] border border-[#24324D] text-slate-300',
      replyQuoteMine: 'bg-indigo-800/80 border-sky-300 text-indigo-100',
      replyQuotePeer: 'bg-[#1A2742] border-sky-400 text-slate-200',
      attachmentCardMine: 'bg-indigo-800/80 text-white hover:bg-indigo-800',
      attachmentCardPeer: 'bg-[#1A2742] text-slate-100 hover:bg-[#223254]',
      drawerBg: 'bg-[#0D1526] text-slate-100',
      drawerBorder: 'border-[#1E293B]',
      drawerDivider: 'divide-[#1E293B]',
      avatarRing: 'ring-[#0D1526]',
      cardSurface: 'bg-[#131D33] text-slate-100',
      cardBorder: 'border-[#24324D]',
      modalSurface: 'bg-[#0F172A] border border-[#263554] text-slate-100',
      popoverBg: 'bg-[#0F172A] text-slate-100',
      popoverBorder: 'border-[#283858]',
      popoverItemHover: 'hover:bg-[#1A2742] text-slate-100',
      popoverItemActive: 'bg-indigo-500/25 text-sky-300 border border-sky-400/40',
    },
  },
  {
    id: 'forest',
    name: 'Forest Focus',
    subtitle: 'Botanical dark emerald calm',
    isDarkSurface: true,
    swatchSurfaceClass: 'bg-[#071412]',
    swatchAccentClass: 'bg-emerald-400',
    swatchRingClass: 'border-emerald-900',
    tokens: {
      shellBg: 'bg-[#071412] text-emerald-50',
      sidebarBg: 'bg-[#050E0C] text-emerald-50',
      sidebarBorder: 'border-[#16332D]',
      sidebarHeading: 'text-emerald-50',
      sidebarSubtext: 'text-emerald-300/75',
      sidebarSectionBg: 'bg-[#0A1B18]',
      sidebarSectionBorder: 'border-[#16332D]',
      sidebarItemActive: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
      sidebarItemInactive: 'text-emerald-100/80 hover:bg-[#0F2722]',
      headerBg: 'bg-[#0B1D19]/95 text-emerald-50 backdrop-blur-sm',
      headerBorder: 'border-[#16332D]',
      headerTitle: 'text-emerald-50',
      headerSubtitle: 'text-emerald-300/80',
      headerButton: 'bg-[#122B25] hover:bg-[#183831] text-emerald-100 border border-[#1E453C]',
      contextBarBg: 'bg-[#091815]',
      contextBarBorder: 'border-[#16332D]',
      contextSelect: 'bg-[#102924] border border-[#1E453C] text-emerald-50',
      tabStripBg: 'bg-[#102924] border border-[#1D423A]',
      tabActive: 'bg-emerald-700 text-white shadow-xs',
      tabInactive: 'text-emerald-100/80 hover:text-white',
      threadBg: 'bg-[#071412]',
      assistantBubble: 'bg-[#102924] border border-[#1D423A] text-emerald-50 shadow-sm',
      assistantAvatar: 'bg-emerald-700 text-white',
      userBubble: 'bg-emerald-700 text-white shadow-md shadow-black/30',
      errorBubble: 'bg-amber-950/75 border border-amber-700 text-amber-100',
      metaText: 'text-emerald-300/75',
      copyButton: 'text-emerald-300/75 hover:text-emerald-100',
      followUpChip: 'bg-[#123029] hover:bg-[#183F36] text-emerald-200 border border-[#225449]',
      loadingCard: 'bg-[#102924] border border-[#1D423A] text-emerald-50',
      composerBarBg: 'bg-[#0B1D19]',
      composerBarBorder: 'border-[#16332D]',
      composerBox: 'bg-[#102924] border border-[#1E453C] focus-within:border-emerald-400',
      composerInput: 'text-emerald-50 placeholder:text-emerald-200/55',
      composerIconBtn: 'text-emerald-300/80 hover:text-emerald-200 hover:bg-[#183831]',
      sendButton: 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-md shadow-black/30',
      primaryBadgeBtn: 'bg-emerald-700 hover:bg-emerald-600 text-white',
      accentText: 'text-emerald-300',
      accentSoftBox: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
      systemPill: 'bg-[#102924] border border-[#1D423A] text-emerald-200',
      replyQuoteMine: 'bg-emerald-900/80 border-emerald-300 text-emerald-100',
      replyQuotePeer: 'bg-[#15352E] border-emerald-400 text-emerald-100',
      attachmentCardMine: 'bg-emerald-900/80 text-white hover:bg-emerald-900',
      attachmentCardPeer: 'bg-[#15352E] text-emerald-50 hover:bg-[#1A4239]',
      drawerBg: 'bg-[#0B1D19] text-emerald-50',
      drawerBorder: 'border-[#16332D]',
      drawerDivider: 'divide-[#16332D]',
      avatarRing: 'ring-[#0B1D19]',
      cardSurface: 'bg-[#102924] text-emerald-50',
      cardBorder: 'border-[#1D423A]',
      modalSurface: 'bg-[#0B1D19] border border-[#1E453C] text-emerald-50',
      popoverBg: 'bg-[#0B1D19] text-emerald-50',
      popoverBorder: 'border-[#1E453C]',
      popoverItemHover: 'hover:bg-[#15352E] text-emerald-50',
      popoverItemActive: 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40',
    },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    subtitle: 'Nordic sky & violet tint',
    isDarkSurface: false,
    swatchSurfaceClass: 'bg-[#EEF3FC]',
    swatchAccentClass: 'bg-violet-600',
    swatchRingClass: 'border-indigo-300',
    tokens: {
      shellBg: 'bg-[#F1F5FD] text-slate-900',
      sidebarBg: 'bg-[#E8EFFB] text-slate-900',
      sidebarBorder: 'border-indigo-200/80',
      sidebarHeading: 'text-slate-900',
      sidebarSubtext: 'text-slate-600',
      sidebarSectionBg: 'bg-[#DFE8FA]',
      sidebarSectionBorder: 'border-indigo-200/80',
      sidebarItemActive: 'bg-violet-600/12 text-violet-800 border border-violet-300',
      sidebarItemInactive: 'text-slate-700 hover:bg-[#DCE6F8]',
      headerBg: 'bg-[#F8FAFF]/95 text-slate-900 backdrop-blur-sm',
      headerBorder: 'border-indigo-200/80',
      headerTitle: 'text-slate-900',
      headerSubtitle: 'text-slate-600',
      headerButton: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200',
      contextBarBg: 'bg-[#EAF0FC]',
      contextBarBorder: 'border-indigo-200/80',
      contextSelect: 'bg-white border border-indigo-200 text-slate-900',
      tabStripBg: 'bg-indigo-100/70 border border-indigo-200',
      tabActive: 'bg-violet-600 text-white shadow-xs',
      tabInactive: 'text-slate-700 hover:text-slate-950',
      threadBg: 'bg-[#F1F5FD]',
      assistantBubble: 'bg-white border border-indigo-200/80 text-slate-900 shadow-xs',
      assistantAvatar: 'bg-gradient-to-tr from-violet-600 to-sky-500 text-white',
      userBubble: 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-600/15',
      errorBubble: 'bg-amber-50 border border-amber-300 text-amber-950',
      metaText: 'text-slate-500',
      copyButton: 'text-slate-500 hover:text-violet-700',
      followUpChip: 'bg-white hover:bg-indigo-50 text-violet-700 border border-indigo-200',
      loadingCard: 'bg-white border border-indigo-200/80 text-slate-800',
      composerBarBg: 'bg-[#F8FAFF]',
      composerBarBorder: 'border-indigo-200/80',
      composerBox: 'bg-white border border-indigo-200 focus-within:border-violet-600',
      composerInput: 'text-slate-900 placeholder:text-slate-400',
      composerIconBtn: 'text-slate-500 hover:text-violet-700 hover:bg-indigo-100/80',
      sendButton: 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:opacity-90 text-white shadow-md shadow-violet-600/20',
      primaryBadgeBtn: 'bg-violet-600 hover:bg-violet-700 text-white',
      accentText: 'text-violet-700',
      accentSoftBox: 'bg-violet-50 text-violet-800 border border-violet-200',
      systemPill: 'bg-indigo-100/80 border border-indigo-200 text-indigo-900',
      replyQuoteMine: 'bg-violet-800/75 border-violet-200 text-violet-100',
      replyQuotePeer: 'bg-indigo-50 border-violet-600 text-slate-700',
      attachmentCardMine: 'bg-violet-800/75 text-white hover:bg-violet-800',
      attachmentCardPeer: 'bg-indigo-50 text-slate-800 hover:bg-indigo-100',
      drawerBg: 'bg-[#F8FAFF] text-slate-900',
      drawerBorder: 'border-indigo-200/80',
      drawerDivider: 'divide-indigo-100',
      avatarRing: 'ring-[#F8FAFF]',
      cardSurface: 'bg-white text-slate-900',
      cardBorder: 'border-indigo-200/80',
      modalSurface: 'bg-white border border-indigo-200 text-slate-900',
      popoverBg: 'bg-white text-slate-900',
      popoverBorder: 'border-indigo-200',
      popoverItemHover: 'hover:bg-indigo-50 text-slate-900',
      popoverItemActive: 'bg-violet-50 text-violet-800 border border-violet-200',
    },
  },
];

const CHAT_THEME_MAP = new Map<ChatThemeId, ChatThemeDefinition>(
  CHAT_THEMES.map((theme) => [theme.id, theme])
);

export function normalizeChatThemeId(raw?: string | null): ChatThemeId {
  if (!raw || typeof raw !== 'string') return 'light';
  const normalized = raw.trim().toLowerCase();
  if (CHAT_THEME_MAP.has(normalized as ChatThemeId)) {
    return normalized as ChatThemeId;
  }
  if (normalized === 'midnight_aurora' || normalized.includes('midnight_aurora')) {
    return 'midnight_aurora';
  }
  if (normalized.includes('midnight') || normalized.includes('obsidian') || normalized.includes('night') || normalized.includes('dark')) {
    return 'midnight';
  }
  if (normalized.includes('forest') || normalized.includes('emerald') || normalized.includes('sage')) {
    return 'forest';
  }
  if (normalized.includes('aurora') || normalized.includes('nordic') || normalized.includes('violet')) {
    return 'aurora';
  }
  return 'light';
}

export function getChatThemeById(id?: string | null): ChatThemeDefinition {
  const normalized = normalizeChatThemeId(id);
  return CHAT_THEME_MAP.get(normalized) || CHAT_THEMES[0];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSavedChatTheme(
  equippedThemeKey?: string | null,
  storage?: StorageLike | null
): ChatThemeId {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;

  if (store) {
    try {
      const saved = store.getItem(CHAT_THEME_STORAGE_KEY);
      if (saved && saved.trim()) {
        return normalizeChatThemeId(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  if (equippedThemeKey && equippedThemeKey.trim()) {
    return normalizeChatThemeId(equippedThemeKey);
  }

  return 'light';
}

export function saveChatTheme(
  themeId: ChatThemeId,
  storage?: StorageLike | null
): ChatThemeId {
  const normalized = normalizeChatThemeId(themeId);
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;

  if (store) {
    try {
      store.setItem(CHAT_THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  }

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(
        new CustomEvent(CHAT_THEME_CHANGE_EVENT, { detail: { themeId: normalized } })
      );
    } catch {
      // Ignore event errors in non-DOM test environments
    }
  }

  return normalized;
}
