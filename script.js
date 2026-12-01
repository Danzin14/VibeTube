const SUPABASE_URL = 'https://jvfeotcjggknulfwfcnu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_UxByfjj6Q2WYFHELI0oZlA_LKe1_AAh';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentTab = 'feed';
let selectedCategory = 'Todos';
let currentVideoId = null;
let editingVideoId = null;
let pendingVideoUrl = '';
let selectedFile = null;
let selectedThumbFile = null;
let pendingThumbUrl = '';
let selectedSubtitleFile = null;
let editSelectedThumbFile = null;
let editPendingThumbUrl = '';
let editRemoveThumbFlag = false;
let editSelectedSubtitleFile = null;
let editRemoveSubtitleFlag = false;
let authMode = 'login';
let currentUser = null;

// YouTube Player State
let ytPlaybackRate = 1;
let ytSelectedQuality = 'auto';
let ytNativeResolutionLabel = 'Original';
let ytSubtitlesEnabled = false;
let ytSubtitleCues = [];
let ytControlsHideTimer = null;

const YT_SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const YT_QUALITY_OPTIONS = [
  { id: 'auto', label: 'Auto' },
  { id: '1080p', label: '1080p HD' },
  { id: '720p', label: '720p HD' },
  { id: '480p', label: '480p' },
  { id: '360p', label: '360p' }
];

const followedCreators = new Set(JSON.parse(localStorage.getItem('vibetube_following') || '[]'));
const likedVideoIds = new Set(JSON.parse(localStorage.getItem('vibetube_likes') || '[]'));
const viewedVideoIdsInSession = new Set();

let videos = [];

function getUserHandle() {
  if (!currentUser) return null;
  const metaHandle = currentUser.user_metadata?.handle;
  if (metaHandle) {
    return metaHandle.startsWith('@') ? metaHandle : '@' + metaHandle;
  }
  const emailPrefix = (currentUser.email || 'criador').split('@')[0];
  return '@' + emailPrefix;
}

function updateAuthUI() {
  const btnOpenAuth = document.getElementById('btnOpenAuth');
  const loggedPill = document.getElementById('loggedUserPill');
  const postCreatorInput = document.getElementById('postCreator');
  const mobAccountLabel = document.getElementById('mobAccountLabel');

  if (currentUser) {
    const handle = getUserHandle();
    btnOpenAuth.classList.add('hidden');
    loggedPill.classList.remove('hidden');
    document.getElementById('navUserHandle').textContent = handle;
    const clean = handle.replace('@', '').toUpperCase();
    document.getElementById('navUserAvatar').textContent = clean.slice(0, 2) || 'VC';
    if (postCreatorInput) postCreatorInput.value = handle;
    if (mobAccountLabel) mobAccountLabel.textContent = 'Sair';
  } else {
    btnOpenAuth.classList.remove('hidden');
    loggedPill.classList.add('hidden');
    if (postCreatorInput) postCreatorInput.value = '';
    if (mobAccountLabel) mobAccountLabel.textContent = 'Entrar';
  }
  renderAll();
}

function handleMobileAccountClick() {
  if (currentUser) {
    if (confirm(`Deseja sair da conta ${getUserHandle()}?`)) {
      handleLogout();
    }
  } else {
    openAuthModal('login');
  }
}

async function initAuth() {
  const { data: { session } } = await db.auth.getSession();
  currentUser = session?.user || null;
  updateAuthUI();

  db.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    updateAuthUI();
  });
}

function openAuthModal(mode = 'login') {
  setAuthMode(mode);
  document.getElementById('authFeedbackMsg').textContent = '';
  document.getElementById('authModal').classList.remove('hidden');
}

function closeAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
  document.getElementById('authForm').reset();
  document.getElementById('authFeedbackMsg').textContent = '';
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === 'signup';
  document.getElementById('authModalTitle').textContent = isSignup ? 'Criar Conta no VibeTube' : 'Entrar no VibeTube';
  document.getElementById('authSubmitBtn').textContent = isSignup ? 'Cadastrar e Entrar' : 'Entrar';
  document.getElementById('signupHandleGroup').classList.toggle('hidden', !isSignup);
  document.getElementById('authHandle').required = isSignup;

  document.getElementById('authModeLoginBtn').classList.toggle('active', !isSignup);
  document.getElementById('authModeSignupBtn').classList.toggle('active', isSignup);
  document.getElementById('authFeedbackMsg').textContent = '';
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const feedback = document.getElementById('authFeedbackMsg');
  const submitBtn = document.getElementById('authSubmitBtn');

  feedback.textContent = '';
  submitBtn.disabled = true;
  submitBtn.textContent = authMode === 'signup' ? 'Criando conta...' : 'Entrando...';

  try {
    if (authMode === 'signup') {
      let rawHandle = document.getElementById('authHandle').value.trim();
      if (!rawHandle) {
        feedback.textContent = 'Escolha um @arroba de criador.';
        return;
      }
      if (!rawHandle.startsWith('@')) rawHandle = '@' + rawHandle;

      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: { handle: rawHandle }
        }
      });

      if (error) {
        feedback.textContent = 'Erro ao cadastrar: ' + error.message;
        return;
      }

      if (data.session) {
        closeAuthModal();
        showToast(`Bem-vindo ao VibeTube, ${rawHandle}!`);
      } else {
        feedback.style.color = '#86efac';
        feedback.textContent = 'Conta criada! Verifique seu e-mail se a confirmação estiver ativa ou faça login.';
      }
    } else {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) {
        feedback.textContent = 'E-mail ou senha inválidos.';
        return;
      }
      closeAuthModal();
      showToast('Login realizado com sucesso!');
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = authMode === 'signup' ? 'Cadastrar e Entrar' : 'Entrar';
  }
}

async function handleLogout() {
  await db.auth.signOut();
  currentUser = null;
  updateAuthUI();
  showToast('Você saiu da sua conta.');
}

function handlePostClick() {
  if (!currentUser) {
    showToast('Faça login ou crie uma conta para postar vídeos.');
    openAuthModal('login');
    return;
  }
  openUploadModal();
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'agora';
  const diffSec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diffSec < 60) return 'agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `há ${diffHour} h`;
  const diffDay = Math.floor(diffHour / 24);
  return `há ${diffDay} d`;
}

function parseViewsCount(viewsVal) {
  if (typeof viewsVal === 'number' && !Number.isNaN(viewsVal)) return viewsVal;
  const digits = String(viewsVal ?? '0').replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function formatViewsLabel(viewsVal) {
  const num = parseViewsCount(viewsVal);
  return num.toLocaleString('pt-BR');
}

async function incrementVideoViews(video) {
  const strId = String(video.id);
  if (viewedVideoIdsInSession.has(strId)) return;
  viewedVideoIdsInSession.add(strId);

  const nextViews = parseViewsCount(video.views) + 1;
  video.views = String(nextViews);
  renderAll();
  if (String(currentVideoId) === strId) {
    updatePlayerModalUI(video);
  }

  const { error } = await db.rpc('increment_video_views', { video_row_id: video.id });
  if (error) {
    await db
      .from('videos')
      .update({ views: String(nextViews) })
      .eq('id', video.id);
  }
}

async function loadVideosFromSupabase() {
  try {
    const { data, error } = await db
      .from('videos')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar vídeos no Supabase:', error.message);
      showToast('Aviso: verifique se a tabela videos foi criada no SQL Editor.');
      renderAll();
      return;
    }

    videos = (data || []).map(row => ({
      ...row,
      timeAgo: formatTimeAgo(row.created_at),
      comments: Array.isArray(row.comments) ? row.comments : []
    }));

    renderAll();
  } catch (err) {
    console.error(err);
    renderAll();
  }
}

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.nav-tab').forEach(btn => btn.classList.remove('active'));
  const activeBtn = document.getElementById(`tab-${tab}`);
  if (activeBtn) activeBtn.classList.add('active');

  document.querySelectorAll('.mobile-nav-item').forEach(btn => btn.classList.remove('active'));
  const activeMobBtn = document.getElementById(`mob-tab-${tab}`);
  if (activeMobBtn) activeMobBtn.classList.add('active');

  const feedSection = document.getElementById('feedSection');
  const clipsSection = document.getElementById('clipsSection');

  if (tab === 'clips') {
    feedSection.classList.add('hidden');
    clipsSection.classList.remove('hidden');
    renderClips();
  } else {
    clipsSection.classList.add('hidden');
    feedSection.classList.remove('hidden');
    document.getElementById('feedTitle').textContent =
      tab === 'following' ? 'Vídeos de Quem Você Segue' : 'Em Alta na Comunidade';
    renderFeed();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectCategory(cat, el) {
  selectedCategory = cat;
  document.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderFeed();
}

function getFilteredVideos(onlyVertical = false) {
  const query = document.getElementById('searchInput').value.trim().toLowerCase();

  return videos.filter(v => {
    if (onlyVertical && v.format !== 'vertical') return false;
    if (currentTab === 'following' && !followedCreators.has(v.creator)) return false;
    if (!onlyVertical && selectedCategory !== 'Todos' && v.category !== selectedCategory) return false;

    if (query) {
      const matchTitle = (v.title || '').toLowerCase().includes(query);
      const matchCreator = (v.creator || '').toLowerCase().includes(query);
      const matchDesc = (v.description || '').toLowerCase().includes(query);
      return matchTitle || matchCreator || matchDesc;
    }
    return true;
  });
}

function isOwner(video) {
  if (!currentUser) return false;
  if (video.user_id && currentUser.id) {
    return video.user_id === currentUser.id;
  }
  const handle = getUserHandle();
  return handle && (video.creator || '').trim().toLowerCase() === handle.trim().toLowerCase();
}

function renderFeed() {
  const grid = document.getElementById('videoGrid');
  const list = getFilteredVideos(false);
  document.getElementById('videoCount').textContent = `${list.length} ${list.length === 1 ? 'vídeo' : 'vídeos'}`;

  if (list.length === 0) {
    grid.innerHTML = `<p style="color: var(--text-secondary); grid-column: 1/-1; padding: 30px 0;">Nenhum vídeo publicado ainda. Faça login e clique em <strong>+ Postar Vídeo</strong> para publicar o primeiro!</p>`;
    return;
  }

  grid.innerHTML = list.map(v => {
    const isFollowing = followedCreators.has(v.creator);
    const isLiked = likedVideoIds.has(String(v.id));
    const canManage = isOwner(v);
    const viewsCount = parseViewsCount(v.views);
    const mediaHtml = v.thumbnail_url
      ? `<img src="${v.thumbnail_url}" alt="${v.title}" style="width:100%;height:100%;object-fit:cover;display:block;" />`
      : `<video src="${v.video_url}" muted preload="metadata"></video>`;
    const ccBadge = v.subtitle_url ? `<span class="badge-format" style="left:auto;right:10px;background:rgba(15,15,25,0.88);border:1px solid rgba(255,255,255,0.25);">CC</span>` : '';

    return `
      <article class="video-card">
        <div class="thumb-wrap" onclick="openPlayerModal('${v.id}')">
          ${mediaHtml}
          <span class="badge-format">${v.format === 'vertical' ? '📱 CLIP 9:16' : '🎬 VÍDEO'}</span>
          ${ccBadge}
          <span class="badge-duration">${v.duration || '01:00'}</span>
        </div>
        <div class="card-body">
          <div class="card-top">
            <div class="avatar-circle" style="background: ${v.avatar_bg || '#7c3aed'}">${v.avatar || 'VC'}</div>
            <div class="card-title-group">
              <h3 class="card-title" onclick="openPlayerModal('${v.id}')">${v.title}</h3>
              <div class="card-creator-row">
                <span class="creator-tag">${v.creator}</span>
                ${canManage
        ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button class="mini-follow" style="border-color:#60a5fa;color:#bfdbfe;" onclick="openEditModal('${v.id}')" title="Editar vídeo">✏️ Editar</button>
                      <button class="mini-follow" style="border-color:#ef4444;color:#fca5a5;" onclick="deleteVideo('${v.id}')" title="Apagar vídeo">🗑️ Apagar</button>
                    </div>`
        : `<button class="mini-follow ${isFollowing ? 'following' : ''}" onclick="toggleFollow('${v.creator}')">${isFollowing ? 'Seguindo' : 'Seguir'}</button>`
      }
              </div>
            </div>
          </div>
          <div class="card-footer">
            <span>${formatViewsLabel(viewsCount)} ${viewsCount === 1 ? 'view' : 'views'} • ${v.timeAgo || 'agora'}</span>
            <div class="card-interactions">
              <button class="${isLiked ? 'liked' : ''}" onclick="toggleLike('${v.id}')">❤️ ${v.likes || 0}</button>
              <button onclick="openPlayerModal('${v.id}')">💬 ${(v.comments || []).length}</button>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderClips() {
  const feed = document.getElementById('clipsFeed');
  const list = getFilteredVideos(true);

  if (list.length === 0) {
    feed.innerHTML = `<p style="color: var(--text-secondary); text-align: center;">Nenhum clip vertical publicado ainda. Poste um vídeo no formato 9:16!</p>`;
    return;
  }

  feed.innerHTML = list.map(v => {
    const canManage = isOwner(v);
    const posterAttr = v.thumbnail_url ? `poster="${v.thumbnail_url}"` : '';
    const viewsCount = parseViewsCount(v.views);
    return `
      <div class="clip-card">
        <video src="${v.video_url}" ${posterAttr} controls loop playsinline onplay="handleClipPlay('${v.id}')"></video>
        <div class="clip-overlay">
          <div class="clip-info">
            <span class="badge-format" style="position:static;">${v.creator} • ${formatViewsLabel(viewsCount)} views</span>
            <h3>${v.title}</h3>
            <p>${v.description || ''}</p>
          </div>
          <div class="clip-sidebar">
            <button class="clip-action" onclick="toggleLike('${v.id}')">
              ❤️
              <span>${v.likes || 0}</span>
            </button>
            <button class="clip-action" onclick="openPlayerModal('${v.id}')">
              💬
              <span>${(v.comments || []).length}</span>
            </button>
            <button class="clip-action" onclick="showToast('Link do clip copiado!')">
              🔗
              <span>Enviar</span>
            </button>
            ${canManage ? `
              <button class="clip-action" style="border-color:#60a5fa;color:#bfdbfe;" onclick="openEditModal('${v.id}')" title="Editar clip">
                ✏️
                <span>Editar</span>
              </button>
              <button class="clip-action" style="border-color:#ef4444;color:#fca5a5;" onclick="deleteVideo('${v.id}')" title="Apagar clip">
                🗑️
                <span>Apagar</span>
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function handleClipPlay(id) {
  const video = videos.find(v => String(v.id) === String(id));
  if (video) incrementVideoViews(video);
}

function renderAll() {
  if (currentTab === 'clips') {
    renderClips();
  } else {
    renderFeed();
  }
}

/* =========================================================
   YOUTUBE-STYLE CUSTOM PLAYER ENGINE
   ========================================================= */
function ytFormatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ytFlashCenter(icon) {
  const flash = document.getElementById('ytCenterFlash');
  if (!flash) return;
  flash.textContent = icon;
  flash.classList.add('show');
  clearTimeout(window._ytFlashTimer);
  window._ytFlashTimer = setTimeout(() => flash.classList.remove('show'), 420);
}

function ytShowControlsTemporarily() {
  const container = document.getElementById('ytPlayerContainer');
  const video = document.getElementById('activeVideoPlayer');
  if (!container) return;
  container.classList.remove('controls-hidden');
  clearTimeout(ytControlsHideTimer);
  if (video && !video.paused && document.getElementById('ytSettingsMenu').classList.contains('hidden')) {
    ytControlsHideTimer = setTimeout(() => {
      container.classList.add('controls-hidden');
    }, 2800);
  }
}

function ytTogglePlay() {
  const video = document.getElementById('activeVideoPlayer');
  if (!video) return;
  if (video.paused) {
    video.play().catch(() => { });
    ytFlashCenter('▶');
  } else {
    video.pause();
    ytFlashCenter('⏸');
  }
}

function ytSkip(seconds) {
  const video = document.getElementById('activeVideoPlayer');
  if (!video || !Number.isFinite(video.duration)) return;
  video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + seconds));
  ytFlashCenter(seconds > 0 ? `+${seconds}s ↻` : `↺ ${seconds}s`);
  ytShowControlsTemporarily();
}

function ytToggleMute() {
  const video = document.getElementById('activeVideoPlayer');
  const slider = document.getElementById('ytVolumeSlider');
  if (!video) return;
  video.muted = !video.muted;
  if (!video.muted && video.volume === 0) {
    video.volume = 0.7;
  }
  if (slider) slider.value = video.muted ? 0 : video.volume;
  ytUpdateVolumeIcon();
}

function ytChangeVolume(val) {
  const video = document.getElementById('activeVideoPlayer');
  if (!video) return;
  const vol = parseFloat(val);
  video.volume = vol;
  video.muted = vol === 0;
  ytUpdateVolumeIcon();
}

function ytUpdateVolumeIcon() {
  const video = document.getElementById('activeVideoPlayer');
  const btn = document.getElementById('ytMuteBtn');
  if (!video || !btn) return;
  if (video.muted || video.volume === 0) {
    btn.textContent = '🔇';
  } else if (video.volume < 0.5) {
    btn.textContent = '🔉';
  } else {
    btn.textContent = '🔊';
  }
}

function ytSetPlaybackSpeed(rate) {
  const video = document.getElementById('activeVideoPlayer');
  ytPlaybackRate = rate;
  if (video) video.playbackRate = rate;

  const label = rate === 1 ? 'Normal ›' : `${rate}x ›`;
  document.getElementById('ytCurrentSpeedLabel').textContent = label;

  const badge = document.getElementById('ytSpeedBadge');
  if (rate !== 1) {
    badge.textContent = `${rate}x`;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  ytRenderSettingsOptions();
  ytCloseSettingsMenu();
  showToast(`Velocidade: ${rate === 1 ? 'Normal (1x)' : rate + 'x'}`);
}

function ytSetQuality(qualityId) {
  ytSelectedQuality = qualityId;
  const found = YT_QUALITY_OPTIONS.find(q => q.id === qualityId);
  let displayLabel = found ? found.label : 'Auto';
  if (qualityId === 'auto') {
    displayLabel = `Auto (${ytNativeResolutionLabel})`;
  }
  document.getElementById('ytCurrentQualityLabel').textContent = `${displayLabel} ›`;
  ytRenderSettingsOptions();
  ytCloseSettingsMenu();
  showToast(`Qualidade selecionada: ${displayLabel}`);
}

function ytToggleSubtitles(forceState = null) {
  if (ytSubtitleCues.length === 0) {
    showToast('Este vídeo não possui arquivo de legenda (.vtt) anexado.');
    return;
  }
  ytSubtitlesEnabled = forceState !== null ? forceState : !ytSubtitlesEnabled;
  const ccBtn = document.getElementById('ytCcBtn');
  const overlay = document.getElementById('ytSubtitleOverlay');

  ccBtn.classList.toggle('active', ytSubtitlesEnabled);
  document.getElementById('ytCurrentSubLabel').textContent = ytSubtitlesEnabled ? 'Português (VTT) ›' : 'Desativadas ›';

  if (!ytSubtitlesEnabled) {
    overlay.classList.add('hidden');
    overlay.textContent = '';
  } else {
    ytRenderActiveSubtitleCue();
  }
  ytRenderSettingsOptions();
}

function ytToggleSettingsMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('ytSettingsMenu');
  const gear = document.getElementById('ytGearBtn');
  const isHidden = menu.classList.contains('hidden');
  if (isHidden) {
    ytOpenSettingsTab('main');
    menu.classList.remove('hidden');
    gear.classList.add('open');
  } else {
    ytCloseSettingsMenu();
  }
}

function ytCloseSettingsMenu() {
  const menu = document.getElementById('ytSettingsMenu');
  const gear = document.getElementById('ytGearBtn');
  if (menu) menu.classList.add('hidden');
  if (gear) gear.classList.remove('open');
}

function ytOpenSettingsTab(tabName) {
  document.getElementById('ytSettingsMainView').classList.toggle('hidden', tabName !== 'main');
  document.getElementById('ytSettingsSpeedView').classList.toggle('hidden', tabName !== 'speed');
  document.getElementById('ytSettingsQualityView').classList.toggle('hidden', tabName !== 'quality');
  document.getElementById('ytSettingsSubView').classList.toggle('hidden', tabName !== 'subtitles');
}

function ytRenderSettingsOptions() {
  const speedList = document.getElementById('ytSpeedOptionsList');
  if (speedList) {
    speedList.innerHTML = YT_SPEED_OPTIONS.map(rate => {
      const active = ytPlaybackRate === rate;
      const text = rate === 1 ? 'Normal' : `${rate}x`;
      return `<button type="button" class="yt-menu-option ${active ? 'selected' : ''}" onclick="ytSetPlaybackSpeed(${rate})">
        <span>${text}</span>
        <span>${active ? '✓' : ''}</span>
      </button>`;
    }).join('');
  }

  const qualityList = document.getElementById('ytQualityOptionsList');
  if (qualityList) {
    qualityList.innerHTML = YT_QUALITY_OPTIONS.map(q => {
      const active = ytSelectedQuality === q.id;
      const label = q.id === 'auto' ? `Auto (${ytNativeResolutionLabel})` : q.label;
      return `<button type="button" class="yt-menu-option ${active ? 'selected' : ''}" onclick="ytSetQuality('${q.id}')">
        <span>${label}</span>
        <span>${active ? '✓' : ''}</span>
      </button>`;
    }).join('');
  }

  const subList = document.getElementById('ytSubOptionsList');
  if (subList) {
    const hasSubs = ytSubtitleCues.length > 0;
    subList.innerHTML = `
      <button type="button" class="yt-menu-option ${!ytSubtitlesEnabled ? 'selected' : ''}" onclick="ytToggleSubtitles(false); ytCloseSettingsMenu();">
        <span>Desativadas</span>
        <span>${!ytSubtitlesEnabled ? '✓' : ''}</span>
      </button>
      <button type="button" class="yt-menu-option ${ytSubtitlesEnabled ? 'selected' : ''}" onclick="ytToggleSubtitles(true); ytCloseSettingsMenu();">
        <span>${hasSubs ? 'Português (.VTT)' : 'Sem arquivo .VTT'}</span>
        <span>${ytSubtitlesEnabled ? '✓' : ''}</span>
      </button>
    `;
  }
}

function ytToggleTheater() {
  const card = document.getElementById('playerModalCard');
  if (!card) return;
  card.classList.toggle('theater-mode');
}

function ytToggleFullscreen() {
  const container = document.getElementById('ytPlayerContainer');
  if (!container) return;
  if (!document.fullscreenElement) {
    container.requestFullscreen?.().catch(() => { });
  } else {
    document.exitFullscreen?.().catch(() => { });
  }
}

/* WebVTT Parser & Live Cue Renderer */
function parseWebVTT(vttText) {
  const cues = [];
  const normalized = vttText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split('\n\n');

  const timeToSec = (str) => {
    const parts = str.trim().replace(',', '.').split(':');
    if (parts.length === 3) {
      return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    }
    if (parts.length === 2) {
      return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
    return 0;
  };

  for (const block of blocks) {
    const lines = block.trim().split('\n').filter(Boolean);
    const arrowLineIdx = lines.findIndex(l => l.includes('-->'));
    if (arrowLineIdx === -1) continue;

    const [startStr, endStr] = lines[arrowLineIdx].split('-->');
    const start = timeToSec(startStr);
    const end = timeToSec(endStr.trim().split(' ')[0]);
    const text = lines
      .slice(arrowLineIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (text) cues.push({ start, end, text });
  }
  return cues;
}

async function ytLoadSubtitlesForVideo(subtitleUrl) {
  ytSubtitleCues = [];
  ytSubtitlesEnabled = false;
  const ccBtn = document.getElementById('ytCcBtn');
  const overlay = document.getElementById('ytSubtitleOverlay');

  ccBtn.classList.remove('active');
  overlay.classList.add('hidden');
  overlay.textContent = '';

  if (!subtitleUrl) {
    document.getElementById('ytCurrentSubLabel').textContent = 'Indisponível ›';
    ytRenderSettingsOptions();
    return;
  }

  try {
    const res = await fetch(subtitleUrl);
    if (!res.ok) throw new Error('Falha ao baixar .vtt');
    const vttContent = await res.text();
    ytSubtitleCues = parseWebVTT(vttContent);
    if (ytSubtitleCues.length > 0) {
      ytSubtitlesEnabled = true;
      ccBtn.classList.add('active');
      document.getElementById('ytCurrentSubLabel').textContent = 'Português (VTT) ›';
      ytRenderActiveSubtitleCue();
    } else {
      document.getElementById('ytCurrentSubLabel').textContent = 'Desativadas ›';
    }
  } catch (err) {
    console.warn('Erro ao carregar legenda VTT:', err);
    document.getElementById('ytCurrentSubLabel').textContent = 'Desativadas ›';
  }
  ytRenderSettingsOptions();
}

function ytRenderActiveSubtitleCue() {
  const video = document.getElementById('activeVideoPlayer');
  const overlay = document.getElementById('ytSubtitleOverlay');
  if (!video || !overlay || !ytSubtitlesEnabled || ytSubtitleCues.length === 0) {
    if (overlay) overlay.classList.add('hidden');
    return;
  }
  const t = video.currentTime;
  const activeCue = ytSubtitleCues.find(c => t >= c.start && t <= c.end);
  if (activeCue) {
    overlay.textContent = activeCue.text;
    overlay.classList.remove('hidden');
  } else {
    overlay.classList.add('hidden');
  }
}

function initYouTubePlayerEvents() {
  const container = document.getElementById('ytPlayerContainer');
  const video = document.getElementById('activeVideoPlayer');
  const progressArea = document.getElementById('ytProgressArea');
  const hoverTime = document.getElementById('ytHoverTime');

  if (!container || !video) return;

  video.addEventListener('click', () => {
    ytCloseSettingsMenu();
    ytTogglePlay();
  });

  video.addEventListener('dblclick', () => {
    ytToggleFullscreen();
  });

  video.addEventListener('play', () => {
    document.getElementById('ytPlayPauseBtn').textContent = '⏸';
    ytShowControlsTemporarily();
  });

  video.addEventListener('pause', () => {
    document.getElementById('ytPlayPauseBtn').textContent = '▶';
    container.classList.remove('controls-hidden');
  });

  video.addEventListener('loadedmetadata', () => {
    document.getElementById('ytDurationTime').textContent = ytFormatDuration(video.duration);
    video.playbackRate = ytPlaybackRate;

    const h = video.videoHeight || 720;
    if (h >= 1080) ytNativeResolutionLabel = '1080p HD';
    else if (h >= 720) ytNativeResolutionLabel = '720p HD';
    else if (h >= 480) ytNativeResolutionLabel = '480p';
    else ytNativeResolutionLabel = `${h}p`;

    if (ytSelectedQuality === 'auto') {
      document.getElementById('ytCurrentQualityLabel').textContent = `Auto (${ytNativeResolutionLabel}) ›`;
    }
    ytRenderSettingsOptions();
  });

  video.addEventListener('timeupdate', () => {
    const duration = video.duration || 0;
    const current = video.currentTime || 0;
    document.getElementById('ytCurrentTime').textContent = ytFormatDuration(current);
    const pct = duration > 0 ? (current / duration) * 100 : 0;
    document.getElementById('ytProgressFilled').style.width = `${pct}%`;
    ytRenderActiveSubtitleCue();
  });

  video.addEventListener('progress', () => {
    if (video.duration > 0 && video.buffered.length > 0) {
      const bufferedEnd = video.buffered.end(video.buffered.length - 1);
      const pct = Math.min(100, (bufferedEnd / video.duration) * 100);
      document.getElementById('ytProgressBuffered').style.width = `${pct}%`;
    }
  });

  progressArea.addEventListener('mousemove', (e) => {
    if (!Number.isFinite(video.duration)) return;
    const rect = progressArea.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    hoverTime.style.left = `${ratio * 100}%`;
    hoverTime.textContent = ytFormatDuration(ratio * video.duration);
  });

  progressArea.addEventListener('click', (e) => {
    if (!Number.isFinite(video.duration)) return;
    const rect = progressArea.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
  });

  container.addEventListener('mousemove', ytShowControlsTemporarily);
  container.addEventListener('touchstart', ytShowControlsTemporarily, { passive: true });
  container.addEventListener('click', (e) => {
    if (!e.target.closest('.yt-settings-anchor')) {
      ytCloseSettingsMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('playerModal');
    if (!modal || modal.classList.contains('hidden')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      ytTogglePlay();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      ytSkip(5);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      ytSkip(-5);
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      ytToggleFullscreen();
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      ytToggleMute();
    } else if (e.key.toLowerCase() === 'c') {
      e.preventDefault();
      ytToggleSubtitles();
    } else if (e.key === 'Escape') {
      closePlayerModal();
    }
  });
}

/* =========================================================
   EDIT VIDEO MODAL
   ========================================================= */
function openEditModal(id) {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }
  const video = videos.find(v => String(v.id) === String(id));
  if (!video || !isOwner(video)) return;

  editingVideoId = video.id;
  editSelectedThumbFile = null;
  editRemoveThumbFlag = false;
  editSelectedSubtitleFile = null;
  editRemoveSubtitleFlag = false;

  if (editPendingThumbUrl) {
    URL.revokeObjectURL(editPendingThumbUrl);
    editPendingThumbUrl = '';
  }

  document.getElementById('editTitle').value = video.title || '';
  document.getElementById('editCategory').value = video.category || 'Música & Beats';
  document.getElementById('editDescription').value = video.description || '';
  document.getElementById('editThumbFileInput').value = '';
  document.getElementById('editSubtitleFileInput').value = '';

  const thumbWrap = document.getElementById('editCurrentThumbWrap');
  const thumbImg = document.getElementById('editPreviewThumb');
  const removeBtn = document.getElementById('btnRemoveExistingThumb');

  if (video.thumbnail_url) {
    thumbImg.src = video.thumbnail_url;
    thumbWrap.classList.remove('hidden');
    thumbWrap.style.display = 'flex';
    removeBtn.classList.remove('hidden');
  } else {
    thumbImg.src = '';
    thumbWrap.classList.add('hidden');
    thumbWrap.style.display = 'none';
  }

  const subStatus = document.getElementById('editSubtitleStatus');
  const removeSubBtn = document.getElementById('btnRemoveEditSubtitle');
  if (video.subtitle_url) {
    subStatus.textContent = 'Legenda .vtt ativa neste vídeo';
    removeSubBtn.classList.remove('hidden');
  } else {
    subStatus.textContent = 'Sem legenda';
    removeSubBtn.classList.add('hidden');
  }

  document.getElementById('editModal').classList.remove('hidden');
}

function closeEditModal() {
  document.getElementById('editModal').classList.add('hidden');
  document.getElementById('editForm').reset();
  editingVideoId = null;
  editSelectedThumbFile = null;
  editRemoveThumbFlag = false;
  editSelectedSubtitleFile = null;
  editRemoveSubtitleFlag = false;
  if (editPendingThumbUrl) {
    URL.revokeObjectURL(editPendingThumbUrl);
    editPendingThumbUrl = '';
  }
}

function previewEditThumbnail(event) {
  const file = event.target.files[0];
  if (!file) return;
  editSelectedThumbFile = file;
  editRemoveThumbFlag = false;
  if (editPendingThumbUrl) URL.revokeObjectURL(editPendingThumbUrl);
  editPendingThumbUrl = URL.createObjectURL(file);

  const thumbWrap = document.getElementById('editCurrentThumbWrap');
  const thumbImg = document.getElementById('editPreviewThumb');
  thumbImg.src = editPendingThumbUrl;
  thumbWrap.classList.remove('hidden');
  thumbWrap.style.display = 'flex';
  document.getElementById('btnRemoveExistingThumb').classList.remove('hidden');
}

function markRemoveEditThumbnail() {
  editSelectedThumbFile = null;
  editRemoveThumbFlag = true;
  if (editPendingThumbUrl) {
    URL.revokeObjectURL(editPendingThumbUrl);
    editPendingThumbUrl = '';
  }
  document.getElementById('editThumbFileInput').value = '';
  const thumbWrap = document.getElementById('editCurrentThumbWrap');
  thumbWrap.classList.add('hidden');
  thumbWrap.style.display = 'none';
  showToast('Capa marcada para remoção ao salvar.');
}

function previewEditSubtitle(event) {
  const file = event.target.files[0];
  if (!file) return;
  editSelectedSubtitleFile = file;
  editRemoveSubtitleFlag = false;
  document.getElementById('editSubtitleStatus').textContent = `Nova legenda: ${file.name}`;
  document.getElementById('btnRemoveEditSubtitle').classList.remove('hidden');
}

function markRemoveEditSubtitle() {
  editSelectedSubtitleFile = null;
  editRemoveSubtitleFlag = true;
  document.getElementById('editSubtitleFileInput').value = '';
  document.getElementById('editSubtitleStatus').textContent = 'Legenda será removida ao salvar';
  document.getElementById('btnRemoveEditSubtitle').classList.add('hidden');
}

async function handleSaveEditVideo(e) {
  e.preventDefault();
  if (!currentUser || editingVideoId === null) return;

  const video = videos.find(v => String(v.id) === String(editingVideoId));
  if (!video || !isOwner(video)) return;

  const submitBtn = document.getElementById('btnSaveEditSubmit');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Salvando...';

  try {
    const newTitle = document.getElementById('editTitle').value.trim();
    const newCategory = document.getElementById('editCategory').value;
    const newDescription = document.getElementById('editDescription').value.trim();

    let updatedThumbUrl = video.thumbnail_url || null;
    let updatedSubtitleUrl = video.subtitle_url || null;
    const marker = '/storage/v1/object/public/videos/';

    if (editSelectedThumbFile) {
      const thumbExt = editSelectedThumbFile.name.split('.').pop() || 'jpg';
      const thumbName = `${currentUser.id}/thumb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${thumbExt}`;

      const { error: uploadErr } = await db.storage
        .from('videos')
        .upload(thumbName, editSelectedThumbFile, { cacheControl: '3600', upsert: false });

      if (uploadErr) {
        alert('Erro ao enviar a nova capa: ' + uploadErr.message);
        return;
      }

      if (video.thumbnail_url && video.thumbnail_url.includes(marker)) {
        const oldPath = decodeURIComponent(video.thumbnail_url.split(marker)[1].split('?')[0]);
        if (oldPath) await db.storage.from('videos').remove([oldPath]);
      }

      const { data: pubData } = db.storage.from('videos').getPublicUrl(thumbName);
      updatedThumbUrl = pubData.publicUrl;
    } else if (editRemoveThumbFlag && video.thumbnail_url) {
      if (video.thumbnail_url.includes(marker)) {
        const oldPath = decodeURIComponent(video.thumbnail_url.split(marker)[1].split('?')[0]);
        if (oldPath) await db.storage.from('videos').remove([oldPath]);
      }
      updatedThumbUrl = null;
    }

    if (editSelectedSubtitleFile) {
      const subName = `${currentUser.id}/sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.vtt`;
      const { error: subUploadErr } = await db.storage
        .from('videos')
        .upload(subName, editSelectedSubtitleFile, {
          contentType: 'text/vtt; charset=utf-8',
          cacheControl: '3600',
          upsert: false
        });

      if (subUploadErr) {
        alert('Erro ao enviar a legenda .vtt: ' + subUploadErr.message);
        return;
      }

      if (video.subtitle_url && video.subtitle_url.includes(marker)) {
        const oldSubPath = decodeURIComponent(video.subtitle_url.split(marker)[1].split('?')[0]);
        if (oldSubPath) await db.storage.from('videos').remove([oldSubPath]);
      }

      const { data: subPubData } = db.storage.from('videos').getPublicUrl(subName);
      updatedSubtitleUrl = subPubData.publicUrl;
    } else if (editRemoveSubtitleFlag && video.subtitle_url) {
      if (video.subtitle_url.includes(marker)) {
        const oldSubPath = decodeURIComponent(video.subtitle_url.split(marker)[1].split('?')[0]);
        if (oldSubPath) await db.storage.from('videos').remove([oldSubPath]);
      }
      updatedSubtitleUrl = null;
    }

    const { error: updateErr } = await db
      .from('videos')
      .update({
        title: newTitle,
        category: newCategory,
        description: newDescription,
        thumbnail_url: updatedThumbUrl,
        subtitle_url: updatedSubtitleUrl
      })
      .eq('id', video.id);

    if (updateErr) {
      alert('Erro ao salvar alterações no banco: ' + updateErr.message);
      return;
    }

    video.title = newTitle;
    video.category = newCategory;
    video.description = newDescription;
    video.thumbnail_url = updatedThumbUrl;
    video.subtitle_url = updatedSubtitleUrl;

    if (String(currentVideoId) === String(video.id)) {
      updatePlayerModalUI(video);
      await ytLoadSubtitlesForVideo(video.subtitle_url);
    }

    closeEditModal();
    renderAll();
    showToast('Vídeo atualizado com sucesso!');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Salvar Alterações';
  }
}

async function deleteVideo(id) {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }
  const strId = String(id);
  const video = videos.find(v => String(v.id) === strId);
  if (!video || !isOwner(video)) return;

  if (!confirm(`Tem certeza que deseja apagar "${video.title}" permanentemente?`)) {
    return;
  }

  showToast('Apagando vídeo...');

  const marker = '/storage/v1/object/public/videos/';
  const filesToRemove = [];

  if (video.video_url && video.video_url.includes(marker)) {
    const filePath = decodeURIComponent(video.video_url.split(marker)[1].split('?')[0]);
    if (filePath) filesToRemove.push(filePath);
  }
  if (video.thumbnail_url && video.thumbnail_url.includes(marker)) {
    const thumbPath = decodeURIComponent(video.thumbnail_url.split(marker)[1].split('?')[0]);
    if (thumbPath) filesToRemove.push(thumbPath);
  }
  if (video.subtitle_url && video.subtitle_url.includes(marker)) {
    const subPath = decodeURIComponent(video.subtitle_url.split(marker)[1].split('?')[0]);
    if (subPath) filesToRemove.push(subPath);
  }

  if (filesToRemove.length > 0) {
    await db.storage.from('videos').remove(filesToRemove);
  }

  const { error: dbErr } = await db.from('videos').delete().eq('id', video.id);
  if (dbErr) {
    alert('Erro ao apagar vídeo do banco de dados: ' + dbErr.message);
    return;
  }

  if (String(currentVideoId) === strId) {
    closePlayerModal();
  }

  videos = videos.filter(v => String(v.id) !== strId);
  renderAll();
  showToast('Vídeo apagado do banco e do Storage!');
}

async function toggleLike(id) {
  const strId = String(id);
  const video = videos.find(v => String(v.id) === strId);
  if (!video) return;

  const alreadyLiked = likedVideoIds.has(strId);
  const delta = alreadyLiked ? -1 : 1;

  if (alreadyLiked) {
    likedVideoIds.delete(strId);
    video.likes = Math.max(0, (video.likes || 1) - 1);
  } else {
    likedVideoIds.add(strId);
    video.likes = (video.likes || 0) + 1;
  }

  localStorage.setItem('vibetube_likes', JSON.stringify([...likedVideoIds]));
  renderAll();
  if (String(currentVideoId) === strId) updatePlayerModalUI(video);

  const { data, error } = await db.rpc('toggle_video_like', {
    video_row_id: video.id,
    delta_val: delta
  });

  if (!error && typeof data === 'number') {
    video.likes = data;
    renderAll();
    if (String(currentVideoId) === strId) updatePlayerModalUI(video);
  }
}

function toggleFollow(creator) {
  if (followedCreators.has(creator)) {
    followedCreators.delete(creator);
    showToast(`Você deixou de seguir ${creator}`);
  } else {
    followedCreators.add(creator);
    showToast(`Agora você segue ${creator}`);
  }
  localStorage.setItem('vibetube_following', JSON.stringify([...followedCreators]));
  renderAll();
  if (currentVideoId) {
    const v = videos.find(item => String(item.id) === String(currentVideoId));
    if (v) updatePlayerModalUI(v);
  }
}

function openPlayerModal(id) {
  const video = videos.find(v => String(v.id) === String(id));
  if (!video) return;
  currentVideoId = video.id;

  const player = document.getElementById('activeVideoPlayer');
  if (video.thumbnail_url) {
    player.setAttribute('poster', video.thumbnail_url);
  } else {
    player.removeAttribute('poster');
  }

  document.getElementById('ytProgressFilled').style.width = '0%';
  document.getElementById('ytProgressBuffered').style.width = '0%';
  document.getElementById('ytCurrentTime').textContent = '0:00';
  document.getElementById('ytDurationTime').textContent = '0:00';

  player.src = video.video_url;
  player.playbackRate = ytPlaybackRate;
  player.play().catch(() => { });

  ytLoadSubtitlesForVideo(video.subtitle_url);
  updatePlayerModalUI(video);
  document.getElementById('playerModal').classList.remove('hidden');
  document.getElementById('ytPlayerContainer').focus();

  incrementVideoViews(video);
}

function updatePlayerModalUI(video) {
  const viewsCount = parseViewsCount(video.views);
  document.getElementById('playerTitle').textContent = video.title;
  document.getElementById('playerCreator').textContent = video.creator;
  document.getElementById('playerAvatar').textContent = video.avatar || 'VC';
  document.getElementById('playerAvatar').style.background = video.avatar_bg || '#7c3aed';
  document.getElementById('playerStats').textContent = `${formatViewsLabel(viewsCount)} ${viewsCount === 1 ? 'visualização' : 'visualizações'} • ${video.timeAgo || 'agora'}`;
  document.getElementById('playerDescription').textContent = video.description || '';
  document.getElementById('playerLikesCount').textContent = video.likes || 0;

  const likeBtn = document.getElementById('playerLikeBtn');
  likeBtn.classList.toggle('liked', likedVideoIds.has(String(video.id)));

  const followBtn = document.getElementById('playerFollowBtn');
  const isFollowing = followedCreators.has(video.creator);
  followBtn.textContent = isFollowing ? 'Seguindo' : 'Seguir';
  followBtn.classList.toggle('following', isFollowing);

  const actionsBar = document.querySelector('.action-buttons');
  let playerEditBtn = document.getElementById('playerEditBtn');
  let playerDelBtn = document.getElementById('playerDeleteBtn');

  if (isOwner(video)) {
    if (!playerEditBtn) {
      playerEditBtn = document.createElement('button');
      playerEditBtn.id = 'playerEditBtn';
      playerEditBtn.className = 'action-btn';
      playerEditBtn.style.borderColor = '#60a5fa';
      playerEditBtn.style.color = '#bfdbfe';
      playerEditBtn.innerHTML = '✏️ Editar';
      actionsBar.appendChild(playerEditBtn);
    }
    playerEditBtn.onclick = () => openEditModal(video.id);
    playerEditBtn.classList.remove('hidden');

    if (!playerDelBtn) {
      playerDelBtn = document.createElement('button');
      playerDelBtn.id = 'playerDeleteBtn';
      playerDelBtn.className = 'action-btn';
      playerDelBtn.style.borderColor = '#ef4444';
      playerDelBtn.style.color = '#fca5a5';
      playerDelBtn.innerHTML = '🗑️ Apagar';
      actionsBar.appendChild(playerDelBtn);
    }
    playerDelBtn.onclick = () => deleteVideo(video.id);
    playerDelBtn.classList.remove('hidden');
  } else {
    if (playerEditBtn) playerEditBtn.classList.add('hidden');
    if (playerDelBtn) playerDelBtn.classList.add('hidden');
  }

  const comments = video.comments || [];
  document.getElementById('commentsCount').textContent = `(${comments.length})`;
  const listEl = document.getElementById('commentsList');
  listEl.innerHTML = comments.length
    ? comments.map(c => `
        <div class="comment-item">
          <div class="comment-top">
            <span class="comment-author">${c.author}</span>
            <span class="comment-time">${c.time}</span>
          </div>
          <div class="comment-text">${c.text}</div>
        </div>
      `).join('')
    : `<p style="color: var(--text-secondary); font-size: 0.85rem;">Seja o primeiro a comentar neste vídeo!</p>`;
}

function toggleLikeCurrent() {
  if (currentVideoId !== null) toggleLike(currentVideoId);
}

function toggleFollowCurrent() {
  const video = videos.find(v => String(v.id) === String(currentVideoId));
  if (video) toggleFollow(video.creator);
}

async function submitComment(e) {
  e.preventDefault();
  if (!currentUser) {
    showToast('Entre na sua conta para comentar.');
    openAuthModal('login');
    return;
  }

  const input = document.getElementById('commentInput');
  const text = input.value.trim();
  if (!text || currentVideoId === null) return;

  const video = videos.find(v => String(v.id) === String(currentVideoId));
  if (!video) return;

  const newComment = {
    author: getUserHandle(),
    text,
    time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  };

  const previousComments = [...(video.comments || [])];
  video.comments = [newComment, ...previousComments];
  input.value = '';
  updatePlayerModalUI(video);
  renderAll();

  const { data, error } = await db.rpc('add_video_comment', {
    video_row_id: video.id,
    comment_obj: newComment
  });

  if (error) {
    video.comments = previousComments;
    updatePlayerModalUI(video);
    renderAll();
    showToast('Erro ao salvar comentário no banco.');
    return;
  }

  if (Array.isArray(data)) {
    video.comments = data;
    updatePlayerModalUI(video);
    renderAll();
  }
  showToast('Comentário publicado e salvo!');
}

function shareCurrentVideo() {
  navigator.clipboard?.writeText(window.location.href).catch(() => { });
  showToast('Link da plataforma copiado!');
}

function reportCurrentVideo() {
  showToast('Denúncia enviada para análise de moderação UGC.');
}

function closePlayerModal() {
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => { });
  }
  const player = document.getElementById('activeVideoPlayer');
  player.pause();
  player.src = '';
  player.removeAttribute('poster');
  ytSubtitleCues = [];
  ytSubtitlesEnabled = false;
  document.getElementById('ytSubtitleOverlay').classList.add('hidden');
  ytCloseSettingsMenu();
  currentVideoId = null;
  document.getElementById('playerModal').classList.add('hidden');
}

/* UPLOAD MODAL */
function openUploadModal() {
  if (!currentUser) {
    openAuthModal('login');
    return;
  }
  document.getElementById('postCreator').value = getUserHandle();
  document.getElementById('uploadModal').classList.remove('hidden');
}

function closeUploadModal() {
  document.getElementById('uploadModal').classList.add('hidden');
  document.getElementById('uploadForm').reset();
  document.getElementById('uploadPreviewVideo').classList.add('hidden');
  document.getElementById('dropPlaceholder').classList.remove('hidden');
  clearSelectedThumbnail();
  clearSelectedSubtitle();
  pendingVideoUrl = '';
  selectedFile = null;
}

function previewSelectedVideo(event) {
  const file = event.target.files[0];
  if (!file) return;
  selectedFile = file;
  pendingVideoUrl = URL.createObjectURL(file);
  showPreviewPlayer(pendingVideoUrl);
}

function previewSelectedThumbnail(event) {
  const file = event.target.files[0];
  if (!file) return;
  selectedThumbFile = file;
  if (pendingThumbUrl) URL.revokeObjectURL(pendingThumbUrl);
  pendingThumbUrl = URL.createObjectURL(file);

  const img = document.getElementById('uploadPreviewThumb');
  img.src = pendingThumbUrl;
  document.getElementById('thumbPreviewWrap').classList.remove('hidden');
  document.getElementById('btnClearThumb').classList.remove('hidden');
}

function clearSelectedThumbnail() {
  selectedThumbFile = null;
  if (pendingThumbUrl) {
    URL.revokeObjectURL(pendingThumbUrl);
    pendingThumbUrl = '';
  }
  const input = document.getElementById('thumbFileInput');
  if (input) input.value = '';
  const wrap = document.getElementById('thumbPreviewWrap');
  if (wrap) wrap.classList.add('hidden');
  const btn = document.getElementById('btnClearThumb');
  if (btn) btn.classList.add('hidden');
}

function previewSelectedSubtitle(event) {
  const file = event.target.files[0];
  if (!file) return;
  selectedSubtitleFile = file;
  document.getElementById('subtitleFileName').textContent = `✅ ${file.name}`;
  document.getElementById('btnClearSubtitle').classList.remove('hidden');
}

function clearSelectedSubtitle() {
  selectedSubtitleFile = null;
  const input = document.getElementById('subtitleFileInput');
  if (input) input.value = '';
  const label = document.getElementById('subtitleFileName');
  if (label) label.textContent = 'Nenhuma legenda selecionada';
  const btn = document.getElementById('btnClearSubtitle');
  if (btn) btn.classList.add('hidden');
}

function useSampleVideo(url) {
  selectedFile = null;
  pendingVideoUrl = url;
  showPreviewPlayer(url);
  showToast('Vídeo de demonstração selecionado!');
}

function showPreviewPlayer(url) {
  const preview = document.getElementById('uploadPreviewVideo');
  preview.src = url;
  preview.classList.remove('hidden');
  document.getElementById('dropPlaceholder').classList.add('hidden');
}

async function handlePublishVideo(e) {
  e.preventDefault();
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const submitBtn = document.getElementById('btnPublishSubmit');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Enviando arquivos...';

  try {
    const creatorHandle = getUserHandle();
    const title = document.getElementById('postTitle').value.trim();
    const format = document.getElementById('postFormat').value;
    const category = document.getElementById('postCategory').value;
    const description = document.getElementById('postTags').value.trim() || 'Publicado na comunidade VibeTube.';

    if (!selectedFile && !pendingVideoUrl) {
      alert('Selecione um arquivo de vídeo do seu dispositivo antes de publicar.');
      return;
    }

    let finalVideoUrl = pendingVideoUrl;
    let finalThumbUrl = null;
    let finalSubtitleUrl = null;

    if (selectedFile) {
      const ext = selectedFile.name.split('.').pop() || 'mp4';
      const fileName = `${currentUser.id}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadError } = await db.storage
        .from('videos')
        .upload(fileName, selectedFile, { cacheControl: '3600', upsert: false });

      if (uploadError) {
        alert('Erro ao enviar o vídeo para o Storage do Supabase: ' + uploadError.message);
        return;
      }

      const { data: publicData } = db.storage.from('videos').getPublicUrl(fileName);
      finalVideoUrl = publicData.publicUrl;
    }

    if (selectedThumbFile) {
      const thumbExt = selectedThumbFile.name.split('.').pop() || 'jpg';
      const thumbName = `${currentUser.id}/thumb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${thumbExt}`;

      const { error: thumbError } = await db.storage
        .from('videos')
        .upload(thumbName, selectedThumbFile, { cacheControl: '3600', upsert: false });

      if (thumbError) {
        alert('Erro ao enviar a imagem de capa: ' + thumbError.message);
        return;
      }

      const { data: thumbPublicData } = db.storage.from('videos').getPublicUrl(thumbName);
      finalThumbUrl = thumbPublicData.publicUrl;
    }

    if (selectedSubtitleFile) {
      const subName = `${currentUser.id}/sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.vtt`;

      const { error: subError } = await db.storage
        .from('videos')
        .upload(subName, selectedSubtitleFile, {
          contentType: 'text/vtt; charset=utf-8',
          cacheControl: '3600',
          upsert: false
        });

      if (subError) {
        alert('Erro ao enviar a legenda .vtt: ' + subError.message);
        return;
      }

      const { data: subPublicData } = db.storage.from('videos').getPublicUrl(subName);
      finalSubtitleUrl = subPublicData.publicUrl;
    }

    const avatarLetters = creatorHandle.replace('@', '').toUpperCase().slice(0, 2) || 'VC';

    const { error: insertError } = await db
      .from('videos')
      .insert([{
        user_id: currentUser.id,
        title,
        creator: creatorHandle,
        avatar: avatarLetters,
        avatar_bg: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
        category,
        format,
        duration: format === 'vertical' ? '00:30' : '02:00',
        views: '0',
        likes: 1,
        video_url: finalVideoUrl,
        thumbnail_url: finalThumbUrl,
        subtitle_url: finalSubtitleUrl,
        description,
        comments: []
      }]);

    if (insertError) {
      alert('Erro ao salvar no banco de dados: ' + insertError.message);
      return;
    }

    closeUploadModal();
    await loadVideosFromSupabase();
    switchTab(format === 'vertical' ? 'clips' : 'feed');
    showToast('Vídeo publicado com sucesso!');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Publicar Agora';
  }
}

function closeModalOnBg(event, modalId) {
  if (event.target.id === modalId) {
    if (modalId === 'playerModal') closePlayerModal();
    if (modalId === 'uploadModal') closeUploadModal();
    if (modalId === 'authModal') closeAuthModal();
    if (modalId === 'editModal') closeEditModal();
  }
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

initYouTubePlayerEvents();
initAuth();
loadVideosFromSupabase();