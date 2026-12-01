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

// Estado do Perfil Público do Criador
let viewingCreatorHandle = null;
let profileSubTab = 'all';

// Estado de Edição da Aparência do Canal
let channelAvatarFile = null;
let channelAvatarPreviewUrl = '';
let removeChannelAvatarFlag = false;
let channelBannerFile = null;
let channelBannerPreviewUrl = '';
let removeChannelBannerFlag = false;

// Estado do Player Estilo YouTube
let ytPlaybackRate = 1;
let ytSelectedQuality = 'auto';
let ytDetectedResolution = '1080p';
let ytCaptionsEnabled = false;
let ytCurrentTrackUrl = null;
let ytHideControlsTimer = null;
let ytIndicatorTimer = null;

const YT_SPEED_OPTIONS = [
  { value: 0.5, label: '0.5x' },
  { value: 0.75, label: '0.75x' },
  { value: 1, label: 'Normal' },
  { value: 1.25, label: '1.25x' },
  { value: 1.5, label: '1.5x' },
  { value: 1.75, label: '1.75x' },
  { value: 2, label: '2x' }
];

const followedCreators = new Set(JSON.parse(localStorage.getItem('vibetube_following') || '[]'));
const likedVideoIds = new Set(JSON.parse(localStorage.getItem('vibetube_likes') || '[]'));
const viewedVideoIdsInSession = new Set();

let videos = [];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeSocialUrl(rawVal, basePrefix) {
  const val = String(rawVal || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (basePrefix) {
    const cleanHandle = val.replace(/^@+/, '');
    return basePrefix + cleanHandle;
  }
  return 'https://' + val;
}

function getUserHandle() {
  if (!currentUser) return null;
  const metaHandle = currentUser.user_metadata?.handle;
  if (metaHandle) {
    return metaHandle.startsWith('@') ? metaHandle : '@' + metaHandle;
  }
  const emailPrefix = (currentUser.email || 'criador').split('@')[0];
  return '@' + emailPrefix;
}

function applyAvatarToElement(el, avatarUrl, fallbackLetters, fallbackBg = '#7c3aed') {
  if (!el) return;
  if (avatarUrl) {
    el.innerHTML = `<img src="${escapeHtml(avatarUrl)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:50%;" />`;
    el.style.background = 'transparent';
    el.style.padding = '0';
  } else {
    el.textContent = fallbackLetters;
    el.style.background = fallbackBg;
  }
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
    const avatarUrl = currentUser.user_metadata?.avatar_url || null;
    applyAvatarToElement(document.getElementById('navUserAvatar'), avatarUrl, clean.slice(0, 2) || 'VC');
    if (postCreatorInput) postCreatorInput.value = handle;
    if (mobAccountLabel) mobAccountLabel.textContent = 'Meu Canal';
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
    openMyProfile();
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
        feedback.textContent = 'Conta criada! Verifique seu e-mail ou faça login.';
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
      showToast('Aviso: verifique a conexão com a tabela videos.');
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

function getCreatorAvatarHTML(video, extraClasses = 'clickable-creator') {
  const safeCreatorAttr = escapeHtml(video.creator || '@criador');
  const isMe = currentUser && getUserHandle()?.trim().toLowerCase() === (video.creator || '').trim().toLowerCase();
  const avatarUrl = isMe
    ? (currentUser.user_metadata?.avatar_url || video.avatar_url || null)
    : (video.avatar_url || null);

  if (avatarUrl) {
    return `<div class="avatar-circle ${extraClasses}" style="overflow:hidden;padding:0;background:transparent;" onclick="openCreatorProfile('${safeCreatorAttr}')" title="Ver canal de ${safeCreatorAttr}">
      <img src="${escapeHtml(avatarUrl)}" alt="${safeCreatorAttr}" style="width:100%;height:100%;object-fit:cover;display:block;" />
    </div>`;
  }

  return `<div class="avatar-circle ${extraClasses}" style="background: ${video.avatar_bg || '#7c3aed'}" onclick="openCreatorProfile('${safeCreatorAttr}')" title="Ver canal de ${safeCreatorAttr}">${escapeHtml(video.avatar || 'VC')}</div>`;
}

function renderVideoCardHTML(v, hideCreatorFollow = false) {
  const isFollowing = followedCreators.has(v.creator);
  const isLiked = likedVideoIds.has(String(v.id));
  const canManage = isOwner(v);
  const viewsCount = parseViewsCount(v.views);
  const mediaHtml = v.thumbnail_url
    ? `<img src="${escapeHtml(v.thumbnail_url)}" alt="${escapeHtml(v.title)}" style="width:100%;height:100%;object-fit:cover;display:block;" />`
    : `<video src="${escapeHtml(v.video_url)}" muted preload="metadata"></video>`;
  const ccBadge = v.subtitle_url ? `<span class="badge-format" style="left:auto;right:10px;top:10px;">CC</span>` : '';
  const safeCreatorAttr = escapeHtml(v.creator || '@criador');

  return `
    <article class="video-card">
      <div class="thumb-wrap" onclick="openPlayerModal('${v.id}')">
        ${mediaHtml}
        <span class="badge-format">${v.format === 'vertical' ? '📱 CLIP 9:16' : '🎬 VÍDEO'}</span>
        ${ccBadge}
        <span class="badge-duration">${escapeHtml(v.duration || '01:00')}</span>
      </div>
      <div class="card-body">
        <div class="card-top">
          ${getCreatorAvatarHTML(v)}
          <div class="card-title-group">
            <h3 class="card-title" onclick="openPlayerModal('${v.id}')">${escapeHtml(v.title)}</h3>
            <div class="card-creator-row">
              <span class="creator-tag clickable-creator" onclick="openCreatorProfile('${safeCreatorAttr}')" title="Ver canal de ${safeCreatorAttr}">${safeCreatorAttr}</span>
              ${canManage
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button class="mini-follow" style="border-color:#60a5fa;color:#bfdbfe;" onclick="openEditModal('${v.id}')" title="Editar título, descrição e capa">✏️ Editar</button>
                    <button class="mini-follow" style="border-color:#ef4444;color:#fca5a5;" onclick="deleteVideo('${v.id}')" title="Apagar vídeo permanentemente">🗑️ Apagar</button>
                  </div>`
      : (hideCreatorFollow
        ? ''
        : `<button class="mini-follow ${isFollowing ? 'following' : ''}" onclick="toggleFollow('${safeCreatorAttr}')">${isFollowing ? 'Seguindo' : 'Seguir'}</button>`
      )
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
}

function renderFeed() {
  const grid = document.getElementById('videoGrid');
  const list = getFilteredVideos(false);
  document.getElementById('videoCount').textContent = `${list.length} ${list.length === 1 ? 'vídeo' : 'vídeos'}`;

  if (list.length === 0) {
    grid.innerHTML = `<p style="color: var(--text-secondary); grid-column: 1/-1; padding: 30px 0;">Nenhum vídeo publicado ainda. Faça login e clique em <strong>+ Postar Vídeo</strong> para publicar o primeiro!</p>`;
    return;
  }

  grid.innerHTML = list.map(v => renderVideoCardHTML(v, false)).join('');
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
    const posterAttr = v.thumbnail_url ? `poster="${escapeHtml(v.thumbnail_url)}"` : '';
    const viewsCount = parseViewsCount(v.views);
    const safeCreator = escapeHtml(v.creator || '@criador');
    return `
      <div class="clip-card">
        <video src="${escapeHtml(v.video_url)}" ${posterAttr} controls loop playsinline onplay="handleClipPlay('${v.id}')"></video>
        <div class="clip-overlay">
          <div class="clip-info">
            <span class="badge-format clickable-creator" style="position:static;" onclick="openCreatorProfile('${safeCreator}')" title="Ver canal de ${safeCreator}">${safeCreator} • ${formatViewsLabel(viewsCount)} views</span>
            <h3>${escapeHtml(v.title)}</h3>
            <p>${escapeHtml(v.description || '')}</p>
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
  if (viewingCreatorHandle && !document.getElementById('creatorProfileModal').classList.contains('hidden')) {
    renderCreatorProfileContent();
  }
}

/* =====================================================
   PUBLIC CREATOR PROFILE MODAL
   ===================================================== */
function openMyProfile() {
  const handle = getUserHandle();
  if (!handle) {
    openAuthModal('login');
    return;
  }
  openCreatorProfile(handle);
}

function openPlayerCreatorProfile() {
  const video = videos.find(v => String(v.id) === String(currentVideoId));
  if (!video || !video.creator) return;
  closePlayerModal();
  openCreatorProfile(video.creator);
}

function openCreatorProfile(creatorHandle) {
  if (!creatorHandle) return;
  const normalized = creatorHandle.startsWith('@') ? creatorHandle : '@' + creatorHandle;
  viewingCreatorHandle = normalized;
  profileSubTab = 'all';

  document.querySelectorAll('.profile-tab-btn').forEach(btn => btn.classList.remove('active'));
  const tabAll = document.getElementById('profTabAll');
  if (tabAll) tabAll.classList.add('active');

  renderCreatorProfileContent();
  document.getElementById('creatorProfileModal').classList.remove('hidden');
}

function closeCreatorProfileModal() {
  document.getElementById('creatorProfileModal').classList.add('hidden');
  viewingCreatorHandle = null;
}

function switchProfileSubTab(subTab) {
  profileSubTab = subTab;
  document.querySelectorAll('.profile-tab-btn').forEach(btn => btn.classList.remove('active'));
  if (subTab === 'all') document.getElementById('profTabAll')?.classList.add('active');
  if (subTab === 'horizontal') document.getElementById('profTabVideos')?.classList.add('active');
  if (subTab === 'vertical') document.getElementById('profTabClips')?.classList.add('active');
  renderCreatorProfileContent();
}

function renderCreatorProfileContent() {
  if (!viewingCreatorHandle) return;
  const targetLower = viewingCreatorHandle.trim().toLowerCase();

  const creatorVideos = videos.filter(
    v => (v.creator || '').trim().toLowerCase() === targetLower
  );

  const horizontalVideos = creatorVideos.filter(v => v.format !== 'vertical');
  const verticalClips = creatorVideos.filter(v => v.format === 'vertical');

  const totalViews = creatorVideos.reduce((acc, v) => acc + parseViewsCount(v.views), 0);
  const totalLikes = creatorVideos.reduce((acc, v) => acc + (Number(v.likes) || 0), 0);

  const isOwnChannel = getUserHandle()?.trim().toLowerCase() === targetLower;
  const sampleVideo = creatorVideos[0];
  const avatarLetters = sampleVideo?.avatar || viewingCreatorHandle.replace('@', '').toUpperCase().slice(0, 2) || 'CR';
  const avatarBg = sampleVideo?.avatar_bg || 'linear-gradient(135deg, #3b82f6, #8b5cf6)';

  const avatarUrl = isOwnChannel
    ? (currentUser?.user_metadata?.avatar_url || sampleVideo?.avatar_url || null)
    : (sampleVideo?.avatar_url || null);

  const bannerUrl = isOwnChannel
    ? (currentUser?.user_metadata?.banner_url || sampleVideo?.banner_url || null)
    : (sampleVideo?.banner_url || null);

  const bioText = isOwnChannel
    ? (currentUser?.user_metadata?.bio ?? sampleVideo?.bio ?? '')
    : (sampleVideo?.bio || '');

  const socials = isOwnChannel
    ? (currentUser?.user_metadata?.socials || sampleVideo?.socials || {})
    : (sampleVideo?.socials || {});

  document.getElementById('profileHandleTitle').textContent = viewingCreatorHandle;
  applyAvatarToElement(document.getElementById('profileAvatar'), avatarUrl, avatarLetters, avatarBg);

  const bannerEl = document.getElementById('profileBannerBg');
  if (bannerEl) {
    bannerEl.style.backgroundImage = bannerUrl ? `url("${bannerUrl}")` : '';
  }

  document.getElementById('profileStatsSummary').textContent =
    `${creatorVideos.length} ${creatorVideos.length === 1 ? 'publicação' : 'publicações'} • ${formatViewsLabel(totalViews)} visualizações totais • ❤️ ${totalLikes.toLocaleString('pt-BR')} curtidas`;

  const bioEl = document.getElementById('profileBioText');
  if (bioEl) {
    if (bioText.trim()) {
      bioEl.textContent = bioText.trim();
      bioEl.classList.remove('hidden');
    } else {
      bioEl.textContent = '';
      bioEl.classList.add('hidden');
    }
  }

  const socialsEl = document.getElementById('profileSocialLinks');
  if (socialsEl) {
    const items = [
      { key: 'instagram', icon: '📸', label: 'Instagram', url: socials.instagram },
      { key: 'youtube', icon: '▶️', label: 'YouTube', url: socials.youtube },
      { key: 'tiktok', icon: '🎵', label: 'TikTok / X', url: socials.tiktok },
      { key: 'website', icon: '🌐', label: 'Site', url: socials.website }
    ].filter(item => item.url && item.url.trim());

    if (items.length > 0) {
      socialsEl.innerHTML = items.map(item => `
        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="social-pill-link">
          <span>${item.icon}</span>
          <span>${item.label}</span>
        </a>
      `).join('');
      socialsEl.classList.remove('hidden');
    } else {
      socialsEl.innerHTML = '';
      socialsEl.classList.add('hidden');
    }
  }

  document.getElementById('profCountAll').textContent = creatorVideos.length;
  document.getElementById('profCountVideos').textContent = horizontalVideos.length;
  document.getElementById('profCountClips').textContent = verticalClips.length;

  const followBtn = document.getElementById('profileFollowBtn');
  const editAppearanceBtn = document.getElementById('btnEditChannelAppearance');

  if (isOwnChannel) {
    followBtn.classList.add('hidden');
    editAppearanceBtn?.classList.remove('hidden');
  } else {
    editAppearanceBtn?.classList.add('hidden');
    followBtn.classList.remove('hidden');
    const isFollowing = followedCreators.has(viewingCreatorHandle);
    followBtn.textContent = isFollowing ? 'Seguindo' : 'Seguir';
    followBtn.classList.toggle('following', isFollowing);
  }

  let filteredList = creatorVideos;
  if (profileSubTab === 'horizontal') filteredList = horizontalVideos;
  if (profileSubTab === 'vertical') filteredList = verticalClips;

  const grid = document.getElementById('profileVideosGrid');
  if (filteredList.length === 0) {
    grid.innerHTML = `<p style="color: var(--text-secondary); grid-column: 1/-1; padding: 24px 0;">Nenhuma publicação nesta aba do canal ${escapeHtml(viewingCreatorHandle)}.</p>`;
    return;
  }

  grid.innerHTML = filteredList.map(v => renderVideoCardHTML(v, true)).join('');
}

function toggleFollowProfileCreator() {
  if (!viewingCreatorHandle) return;
  toggleFollow(viewingCreatorHandle);
  renderCreatorProfileContent();
}

function shareCreatorProfile() {
  if (!viewingCreatorHandle) return;
  navigator.clipboard?.writeText(window.location.href).catch(() => { });
  showToast(`Link do canal ${viewingCreatorHandle} copiado!`);
}

/* =====================================================
   PERSONALIZAR FOTO, BANNER, BIO E LINKS DO CANAL
   ===================================================== */
function openChannelAppearanceModal() {
  if (!currentUser) return;
  channelAvatarFile = null;
  removeChannelAvatarFlag = false;
  channelBannerFile = null;
  removeChannelBannerFlag = false;

  if (channelAvatarPreviewUrl) {
    URL.revokeObjectURL(channelAvatarPreviewUrl);
    channelAvatarPreviewUrl = '';
  }
  if (channelBannerPreviewUrl) {
    URL.revokeObjectURL(channelBannerPreviewUrl);
    channelBannerPreviewUrl = '';
  }

  document.getElementById('channelAvatarInput').value = '';
  document.getElementById('channelBannerInput').value = '';

  const meta = currentUser.user_metadata || {};
  const handle = getUserHandle() || '@voce';
  const letters = handle.replace('@', '').toUpperCase().slice(0, 2) || 'VC';
  const currentAvatar = meta.avatar_url || null;
  const currentBanner = meta.banner_url || null;

  applyAvatarToElement(document.getElementById('appearanceAvatarPreview'), currentAvatar, letters);

  const bannerPrev = document.getElementById('appearanceBannerPreview');
  bannerPrev.style.backgroundImage = currentBanner
    ? `url("${currentBanner}")`
    : 'linear-gradient(135deg, #1e1b4b, #312e81)';

  document.getElementById('channelBioInput').value = meta.bio || '';
  const socials = meta.socials || {};
  document.getElementById('channelSocialIg').value = socials.instagram || '';
  document.getElementById('channelSocialYt').value = socials.youtube || '';
  document.getElementById('channelSocialTt').value = socials.tiktok || '';
  document.getElementById('channelSocialWeb').value = socials.website || '';

  document.getElementById('channelAppearanceModal').classList.remove('hidden');
}

function closeChannelAppearanceModal() {
  document.getElementById('channelAppearanceModal').classList.add('hidden');
  if (channelAvatarPreviewUrl) {
    URL.revokeObjectURL(channelAvatarPreviewUrl);
    channelAvatarPreviewUrl = '';
  }
  if (channelBannerPreviewUrl) {
    URL.revokeObjectURL(channelBannerPreviewUrl);
    channelBannerPreviewUrl = '';
  }
}

function previewChannelAvatar(event) {
  const file = event.target.files[0];
  if (!file) return;
  channelAvatarFile = file;
  removeChannelAvatarFlag = false;
  if (channelAvatarPreviewUrl) URL.revokeObjectURL(channelAvatarPreviewUrl);
  channelAvatarPreviewUrl = URL.createObjectURL(file);
  applyAvatarToElement(document.getElementById('appearanceAvatarPreview'), channelAvatarPreviewUrl, 'VC');
}

function markRemoveChannelAvatar() {
  channelAvatarFile = null;
  removeChannelAvatarFlag = true;
  document.getElementById('channelAvatarInput').value = '';
  const letters = (getUserHandle() || '@VC').replace('@', '').toUpperCase().slice(0, 2);
  applyAvatarToElement(document.getElementById('appearanceAvatarPreview'), null, letters);
  showToast('Foto de perfil marcada para remoção.');
}

function previewChannelBanner(event) {
  const file = event.target.files[0];
  if (!file) return;
  channelBannerFile = file;
  removeChannelBannerFlag = false;
  if (channelBannerPreviewUrl) URL.revokeObjectURL(channelBannerPreviewUrl);
  channelBannerPreviewUrl = URL.createObjectURL(file);
  document.getElementById('appearanceBannerPreview').style.backgroundImage = `url("${channelBannerPreviewUrl}")`;
}

function markRemoveChannelBanner() {
  channelBannerFile = null;
  removeChannelBannerFlag = true;
  document.getElementById('channelBannerInput').value = '';
  document.getElementById('appearanceBannerPreview').style.backgroundImage = 'linear-gradient(135deg, #1e1b4b, #312e81)';
  showToast('Banner marcado para remoção.');
}

async function handleSaveChannelAppearance(e) {
  e.preventDefault();
  if (!currentUser) return;

  const btn = document.getElementById('btnSaveAppearanceSubmit');
  btn.disabled = true;
  btn.textContent = 'Salvando...';

  try {
    let nextAvatarUrl = currentUser.user_metadata?.avatar_url || null;
    let nextBannerUrl = currentUser.user_metadata?.banner_url || null;

    if (channelAvatarFile) {
      const ext = channelAvatarFile.name.split('.').pop() || 'jpg';
      const path = `${currentUser.id}/avatar_${Date.now()}.${ext}`;
      const { error: upErr } = await db.storage
        .from('videos')
        .upload(path, channelAvatarFile, { cacheControl: '3600', upsert: false });

      if (upErr) {
        alert('Erro ao enviar foto de perfil: ' + upErr.message);
        return;
      }
      nextAvatarUrl = db.storage.from('videos').getPublicUrl(path).data.publicUrl;
    } else if (removeChannelAvatarFlag) {
      nextAvatarUrl = null;
    }

    if (channelBannerFile) {
      const ext = channelBannerFile.name.split('.').pop() || 'jpg';
      const path = `${currentUser.id}/banner_${Date.now()}.${ext}`;
      const { error: upErr } = await db.storage
        .from('videos')
        .upload(path, channelBannerFile, { cacheControl: '3600', upsert: false });

      if (upErr) {
        alert('Erro ao enviar banner: ' + upErr.message);
        return;
      }
      nextBannerUrl = db.storage.from('videos').getPublicUrl(path).data.publicUrl;
    } else if (removeChannelBannerFlag) {
      nextBannerUrl = null;
    }

    const nextBio = document.getElementById('channelBioInput').value.trim();
    const nextSocials = {
      instagram: normalizeSocialUrl(document.getElementById('channelSocialIg').value, 'https://instagram.com/'),
      youtube: normalizeSocialUrl(document.getElementById('channelSocialYt').value, 'https://youtube.com/@'),
      tiktok: normalizeSocialUrl(document.getElementById('channelSocialTt').value, 'https://tiktok.com/@'),
      website: normalizeSocialUrl(document.getElementById('channelSocialWeb').value, '')
    };

    const { data, error } = await db.auth.updateUser({
      data: {
        avatar_url: nextAvatarUrl,
        banner_url: nextBannerUrl,
        bio: nextBio,
        socials: nextSocials
      }
    });

    if (error) {
      alert('Erro ao atualizar perfil: ' + error.message);
      return;
    }

    // Sincroniza nos vídeos do criador para visitantes deslogados verem
    await db
      .from('videos')
      .update({
        avatar_url: nextAvatarUrl,
        banner_url: nextBannerUrl,
        bio: nextBio,
        socials: nextSocials
      })
      .eq('user_id', currentUser.id);

    videos.forEach(v => {
      if (v.user_id === currentUser.id) {
        v.avatar_url = nextAvatarUrl;
        v.banner_url = nextBannerUrl;
        v.bio = nextBio;
        v.socials = nextSocials;
      }
    });

    currentUser = data.user;
    updateAuthUI();
    renderCreatorProfileContent();
    closeChannelAppearanceModal();
    showToast('Perfil público, bio e links atualizados!');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Salvar Perfil';
  }
}

/* =====================================================
   YOUTUBE-STYLE CUSTOM VIDEO PLAYER CONTROLS
   ===================================================== */
function formatPlayerTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function triggerCenterIndicator(symbol) {
  const el = document.getElementById('ytCenterIndicator');
  if (!el) return;
  el.textContent = symbol;
  el.classList.remove('hidden');
  void el.offsetWidth;
  clearTimeout(ytIndicatorTimer);
  ytIndicatorTimer = setTimeout(() => el.classList.add('hidden'), 520);
}

function showYtControlsTemporarily() {
  const container = document.getElementById('ytPlayerContainer');
  if (!container) return;
  container.classList.remove('controls-hidden');
  scheduleHideYtControls();
}

function scheduleHideYtControls() {
  clearTimeout(ytHideControlsTimer);
  const player = document.getElementById('activeVideoPlayer');
  const menu = document.getElementById('ytSettingsMenu');
  if (!player || player.paused || (menu && !menu.classList.contains('hidden'))) return;

  ytHideControlsTimer = setTimeout(() => {
    const container = document.getElementById('ytPlayerContainer');
    if (container && !player.paused) {
      container.classList.add('controls-hidden');
    }
  }, 2600);
}

function toggleYtPlay() {
  const player = document.getElementById('activeVideoPlayer');
  if (!player) return;
  closeYtSettingsMenu();
  if (player.paused) {
    player.play().catch(() => { });
    triggerCenterIndicator('▶');
  } else {
    player.pause();
    triggerCenterIndicator('❚❚');
  }
  showYtControlsTemporarily();
}

function skipYtSeconds(delta) {
  const player = document.getElementById('activeVideoPlayer');
  if (!player || !Number.isFinite(player.duration)) return;
  player.currentTime = Math.min(Math.max(0, player.currentTime + delta), player.duration);
  triggerCenterIndicator(delta > 0 ? `+${delta}s` : `${delta}s`);
  showYtControlsTemporarily();
}

function seekYtVideo(event) {
  const player = document.getElementById('activeVideoPlayer');
  const wrap = document.getElementById('ytProgressWrap');
  if (!player || !wrap || !Number.isFinite(player.duration) || player.duration <= 0) return;

  const rect = wrap.getBoundingClientRect();
  const ratio = Math.min(Math.max(0, (event.clientX - rect.left) / rect.width), 1);
  player.currentTime = ratio * player.duration;
  updateYtProgressUI();
}

function previewYtHoverTime(event) {
  const player = document.getElementById('activeVideoPlayer');
  const wrap = document.getElementById('ytProgressWrap');
  const tooltip = document.getElementById('ytHoverTooltip');
  if (!player || !wrap || !tooltip || !Number.isFinite(player.duration) || player.duration <= 0) return;

  const rect = wrap.getBoundingClientRect();
  const x = Math.min(Math.max(0, event.clientX - rect.left), rect.width);
  const ratio = x / rect.width;
  tooltip.textContent = formatPlayerTime(ratio * player.duration);
  tooltip.style.left = `${x}px`;
  tooltip.classList.remove('hidden');
}

function hideYtHoverTime() {
  const tooltip = document.getElementById('ytHoverTooltip');
  if (tooltip) tooltip.classList.add('hidden');
}

function toggleYtMute() {
  const player = document.getElementById('activeVideoPlayer');
  if (!player) return;
  player.muted = !player.muted;
  if (!player.muted && player.volume === 0) {
    player.volume = 0.7;
  }
  updateYtVolumeUI();
}

function changeYtVolume(val) {
  const player = document.getElementById('activeVideoPlayer');
  if (!player) return;
  const vol = parseFloat(val);
  player.volume = vol;
  player.muted = vol === 0;
  updateYtVolumeUI();
}

function updateYtVolumeUI() {
  const player = document.getElementById('activeVideoPlayer');
  const muteBtn = document.getElementById('ytMuteBtn');
  const slider = document.getElementById('ytVolumeSlider');
  if (!player || !muteBtn || !slider) return;

  const effectiveVol = player.muted ? 0 : player.volume;
  slider.value = effectiveVol;
  if (effectiveVol === 0) muteBtn.textContent = '🔇';
  else if (effectiveVol < 0.5) muteBtn.textContent = '🔉';
  else muteBtn.textContent = '🔊';
}

function updateYtProgressUI() {
  const player = document.getElementById('activeVideoPlayer');
  if (!player) return;

  const current = player.currentTime || 0;
  const duration = Number.isFinite(player.duration) ? player.duration : 0;
  const pct = duration > 0 ? (current / duration) * 100 : 0;

  document.getElementById('ytProgressFilled').style.width = `${pct}%`;
  document.getElementById('ytCurrentTime').textContent = formatPlayerTime(current);
  document.getElementById('ytDurationTime').textContent = formatPlayerTime(duration);

  if (player.buffered && player.buffered.length > 0 && duration > 0) {
    const buffEnd = player.buffered.end(player.buffered.length - 1);
    const buffPct = Math.min(100, (buffEnd / duration) * 100);
    document.getElementById('ytProgressBuffered').style.width = `${buffPct}%`;
  }
}

/* SUBTITLES / CAPTIONS (.VTT) */
function setupPlayerSubtitleTrack(subtitleUrl) {
  const player = document.getElementById('activeVideoPlayer');
  const overlay = document.getElementById('ytCaptionOverlay');
  const captionText = document.getElementById('ytCaptionText');
  if (!player) return;

  player.querySelectorAll('track').forEach(t => t.remove());
  overlay.classList.add('hidden');
  captionText.textContent = '';
  ytCurrentTrackUrl = subtitleUrl || null;

  if (!subtitleUrl) {
    ytCaptionsEnabled = false;
    updateYtCaptionsUI();
    return;
  }

  const track = document.createElement('track');
  track.kind = 'subtitles';
  track.label = 'Português (Brasil)';
  track.srclang = 'pt';
  track.src = subtitleUrl;
  track.default = true;
  player.appendChild(track);

  ytCaptionsEnabled = true;

  setTimeout(() => {
    const textTrack = player.textTracks && player.textTracks[0];
    if (textTrack) {
      textTrack.mode = ytCaptionsEnabled ? 'hidden' : 'disabled';
      textTrack.oncuechange = () => {
        if (!ytCaptionsEnabled) {
          overlay.classList.add('hidden');
          return;
        }
        const activeCues = textTrack.activeCues;
        if (activeCues && activeCues.length > 0) {
          const lines = Array.from(activeCues).map(c => c.text).join('\n');
          captionText.textContent = lines;
          overlay.classList.remove('hidden');
        } else {
          overlay.classList.add('hidden');
        }
      };
    }
  }, 80);

  updateYtCaptionsUI();
}

function setYtCaptionsState(enabled) {
  const player = document.getElementById('activeVideoPlayer');
  const overlay = document.getElementById('ytCaptionOverlay');
  if (!ytCurrentTrackUrl) {
    showToast('Este vídeo não possui arquivo de legenda (.vtt) anexado.');
    ytCaptionsEnabled = false;
    updateYtCaptionsUI();
    return;
  }

  ytCaptionsEnabled = enabled;
  const textTrack = player?.textTracks?.[0];
  if (textTrack) {
    textTrack.mode = enabled ? 'hidden' : 'disabled';
  }
  if (!enabled && overlay) {
    overlay.classList.add('hidden');
  }
  updateYtCaptionsUI();
  renderYtSettingsMenus();
}

function toggleYtCaptionsQuick() {
  if (!ytCurrentTrackUrl) {
    showToast('Este vídeo não possui legenda (.vtt). O criador pode adicionar ao editar o vídeo.');
    return;
  }
  setYtCaptionsState(!ytCaptionsEnabled);
  showToast(ytCaptionsEnabled ? 'Legendas ativadas (PT-BR)' : 'Legendas desativadas');
}

function updateYtCaptionsUI() {
  const ccBtn = document.getElementById('ytCcBtn');
  const valLabel = document.getElementById('ytValCaptions');
  if (!ccBtn || !valLabel) return;

  ccBtn.classList.toggle('disabled-track', !ytCurrentTrackUrl);
  ccBtn.classList.toggle('active', Boolean(ytCurrentTrackUrl && ytCaptionsEnabled));

  if (!ytCurrentTrackUrl) {
    valLabel.textContent = 'Indisponível ▸';
  } else {
    valLabel.textContent = ytCaptionsEnabled ? 'Português ▸' : 'Desativadas ▸';
  }
}

/* SPEED & QUALITY GEAR MENU */
function setYtPlaybackRate(rate) {
  const player = document.getElementById('activeVideoPlayer');
  ytPlaybackRate = rate;
  if (player) player.playbackRate = rate;

  const badge = document.getElementById('ytSpeedBadge');
  const valLabel = document.getElementById('ytValSpeed');
  if (badge) {
    badge.textContent = `${rate}x`;
    badge.classList.toggle('hidden', rate === 1);
  }
  if (valLabel) {
    valLabel.textContent = rate === 1 ? 'Normal ▸' : `${rate}x ▸`;
  }
  renderYtSettingsMenus();
  closeYtSettingsMenu();
  showToast(`Velocidade: ${rate === 1 ? 'Normal (1x)' : rate + 'x'}`);
}

function getAvailableQualityOptions() {
  const nativeH = parseInt(ytDetectedResolution, 10) || 1080;
  const base = [
    { id: 'auto', label: `Auto (${ytDetectedResolution})`, tag: 'HD' },
    { id: '1080p', label: '1080p60', tag: 'HD' },
    { id: '720p', label: '720p', tag: 'HD' },
    { id: '480p', label: '480p', tag: '' },
    { id: '360p', label: '360p', tag: '' }
  ];
  if (nativeH >= 1440) {
    base.splice(1, 0, { id: '1440p', label: '1440p60', tag: '2K' });
  }
  return base;
}

function setYtQuality(qualityId) {
  ytSelectedQuality = qualityId;
  const valLabel = document.getElementById('ytValQuality');
  const hdBadge = document.getElementById('ytGearHdBadge');

  const labelText = qualityId === 'auto' ? `Auto (${ytDetectedResolution})` : qualityId;
  if (valLabel) valLabel.textContent = `${labelText} ▸`;

  const isHd = qualityId === 'auto'
    ? parseInt(ytDetectedResolution, 10) >= 720
    : parseInt(qualityId, 10) >= 720;
  if (hdBadge) hdBadge.classList.toggle('hidden', !isHd);

  renderYtSettingsMenus();
  closeYtSettingsMenu();
  showToast(`Qualidade definida para ${labelText}`);
}

function renderYtSettingsMenus() {
  const capList = document.getElementById('ytCaptionsOptionsList');
  if (capList) {
    if (!ytCurrentTrackUrl) {
      capList.innerHTML = `<div style="padding:10px 14px;color:#94a3b8;font-size:0.82rem;">Nenhuma faixa de legenda (.vtt) anexada a este vídeo.</div>`;
    } else {
      capList.innerHTML = `
        <button type="button" class="yt-menu-option" onclick="setYtCaptionsState(false); closeYtSettingsMenu();">
          <span><span class="yt-check">${!ytCaptionsEnabled ? '✓' : ''}</span> Desativadas</span>
        </button>
        <button type="button" class="yt-menu-option" onclick="setYtCaptionsState(true); closeYtSettingsMenu();">
          <span><span class="yt-check">${ytCaptionsEnabled ? '✓' : ''}</span> Português (Brasil)</span>
        </button>
      `;
    }
  }

  const speedList = document.getElementById('ytSpeedOptionsList');
  if (speedList) {
    speedList.innerHTML = YT_SPEED_OPTIONS.map(opt => `
      <button type="button" class="yt-menu-option" onclick="setYtPlaybackRate(${opt.value})">
        <span><span class="yt-check">${ytPlaybackRate === opt.value ? '✓' : ''}</span> ${opt.label}</span>
      </button>
    `).join('');
  }

  const qualList = document.getElementById('ytQualityOptionsList');
  if (qualList) {
    qualList.innerHTML = getAvailableQualityOptions().map(opt => `
      <button type="button" class="yt-menu-option" onclick="setYtQuality('${opt.id}')">
        <span>
          <span class="yt-check">${ytSelectedQuality === opt.id ? '✓' : ''}</span>
          ${opt.label}
          ${opt.tag ? `<span class="yt-quality-tag">${opt.tag}</span>` : ''}
        </span>
      </button>
    `).join('');
  }
}

function toggleYtSettingsMenu() {
  const menu = document.getElementById('ytSettingsMenu');
  const gear = document.getElementById('ytGearBtn');
  if (!menu) return;
  const willOpen = menu.classList.contains('hidden');
  if (willOpen) {
    backYtSettingsHome();
    renderYtSettingsMenus();
    menu.classList.remove('hidden');
    gear?.classList.add('open');
  } else {
    closeYtSettingsMenu();
  }
}

function openYtSettingsDirect(sub) {
  const menu = document.getElementById('ytSettingsMenu');
  const gear = document.getElementById('ytGearBtn');
  renderYtSettingsMenus();
  menu.classList.remove('hidden');
  gear?.classList.add('open');
  openYtSettingsSub(sub);
}

function closeYtSettingsMenu() {
  const menu = document.getElementById('ytSettingsMenu');
  const gear = document.getElementById('ytGearBtn');
  if (menu) menu.classList.add('hidden');
  if (gear) gear.classList.remove('open');
  backYtSettingsHome();
}

function openYtSettingsSub(sub) {
  document.getElementById('ytSettingsHome').classList.add('hidden');
  document.getElementById('ytSettingsCaptions').classList.add('hidden');
  document.getElementById('ytSettingsSpeed').classList.add('hidden');
  document.getElementById('ytSettingsQuality').classList.add('hidden');

  if (sub === 'captions') document.getElementById('ytSettingsCaptions').classList.remove('hidden');
  if (sub === 'speed') document.getElementById('ytSettingsSpeed').classList.remove('hidden');
  if (sub === 'quality') document.getElementById('ytSettingsQuality').classList.remove('hidden');
}

function backYtSettingsHome() {
  document.getElementById('ytSettingsHome')?.classList.remove('hidden');
  document.getElementById('ytSettingsCaptions')?.classList.add('hidden');
  document.getElementById('ytSettingsSpeed')?.classList.add('hidden');
  document.getElementById('ytSettingsQuality')?.classList.add('hidden');
}

function toggleYtTheater() {
  const card = document.getElementById('playerModalCard');
  if (!card) return;
  card.classList.toggle('theater-mode');
}

function toggleYtFullscreen() {
  const container = document.getElementById('ytPlayerContainer');
  if (!container) return;
  if (!document.fullscreenElement) {
    container.requestFullscreen?.().catch(() => { });
  } else {
    document.exitFullscreen?.().catch(() => { });
  }
}

function initYtPlayerListeners() {
  const player = document.getElementById('activeVideoPlayer');
  if (!player) return;

  player.addEventListener('play', () => {
    document.getElementById('ytPlayPauseBtn').textContent = '❚❚';
    scheduleHideYtControls();
  });

  player.addEventListener('pause', () => {
    document.getElementById('ytPlayPauseBtn').textContent = '▶';
    document.getElementById('ytPlayerContainer')?.classList.remove('controls-hidden');
  });

  player.addEventListener('timeupdate', updateYtProgressUI);
  player.addEventListener('progress', updateYtProgressUI);

  player.addEventListener('loadedmetadata', () => {
    updateYtProgressUI();
    const h = player.videoHeight || 1080;
    if (h >= 1440) ytDetectedResolution = '1440p';
    else if (h >= 1080) ytDetectedResolution = '1080p';
    else if (h >= 720) ytDetectedResolution = '720p';
    else ytDetectedResolution = '480p';

    if (ytSelectedQuality === 'auto') {
      document.getElementById('ytValQuality').textContent = `Auto (${ytDetectedResolution}) ▸`;
    }
    renderYtSettingsMenus();
  });

  document.addEventListener('keydown', e => {
    const modal = document.getElementById('playerModal');
    if (!modal || modal.classList.contains('hidden')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      toggleYtPlay();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      skipYtSeconds(-5);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      skipYtSeconds(5);
    } else if (e.key.toLowerCase() === 'm') {
      toggleYtMute();
    } else if (e.key.toLowerCase() === 'f') {
      toggleYtFullscreen();
    } else if (e.key.toLowerCase() === 't') {
      toggleYtTheater();
    } else if (e.key.toLowerCase() === 'c') {
      toggleYtCaptionsQuick();
    }
  });
}

/* =====================================================
   EDIT VIDEO MODAL
   ===================================================== */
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
  const subRemoveBtn = document.getElementById('btnRemoveExistingSubtitle');
  if (video.subtitle_url) {
    subStatus.textContent = 'Legenda .vtt ativa';
    subRemoveBtn.classList.remove('hidden');
  } else {
    subStatus.textContent = 'Sem legenda';
    subRemoveBtn.classList.add('hidden');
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
  document.getElementById('editSubtitleStatus').textContent = `Nova: ${file.name}`;
  document.getElementById('btnRemoveExistingSubtitle').classList.remove('hidden');
}

function markRemoveEditSubtitle() {
  editSelectedSubtitleFile = null;
  editRemoveSubtitleFlag = true;
  document.getElementById('editSubtitleFileInput').value = '';
  document.getElementById('editSubtitleStatus').textContent = 'Legenda será removida ao salvar';
  document.getElementById('btnRemoveExistingSubtitle').classList.add('hidden');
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
      const { error: subUpErr } = await db.storage
        .from('videos')
        .upload(subName, editSelectedSubtitleFile, {
          cacheControl: '3600',
          contentType: 'text/vtt',
          upsert: false
        });

      if (subUpErr) {
        alert('Erro ao enviar a legenda (.vtt): ' + subUpErr.message);
        return;
      }

      if (video.subtitle_url && video.subtitle_url.includes(marker)) {
        const oldSubPath = decodeURIComponent(video.subtitle_url.split(marker)[1].split('?')[0]);
        if (oldSubPath) await db.storage.from('videos').remove([oldSubPath]);
      }

      const { data: pubSub } = db.storage.from('videos').getPublicUrl(subName);
      updatedSubtitleUrl = pubSub.publicUrl;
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
      setupPlayerSubtitleTrack(video.subtitle_url);
      updatePlayerModalUI(video);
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
  showToast('Vídeo, capa e legenda apagados do banco e do Storage!');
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

  closeYtSettingsMenu();
  const player = document.getElementById('activeVideoPlayer');
  if (video.thumbnail_url) {
    player.setAttribute('poster', video.thumbnail_url);
  } else {
    player.removeAttribute('poster');
  }
  player.src = video.video_url;
  player.playbackRate = ytPlaybackRate;
  updateYtVolumeUI();

  setupPlayerSubtitleTrack(video.subtitle_url);
  player.play().catch(() => { });

  updatePlayerModalUI(video);
  document.getElementById('playerModal').classList.remove('hidden');
  showYtControlsTemporarily();

  incrementVideoViews(video);
}

function updatePlayerModalUI(video) {
  const viewsCount = parseViewsCount(video.views);
  document.getElementById('playerTitle').textContent = video.title;
  document.getElementById('playerCreator').textContent = video.creator;

  const isMe = currentUser && getUserHandle()?.trim().toLowerCase() === (video.creator || '').trim().toLowerCase();
  const avatarUrl = isMe
    ? (currentUser.user_metadata?.avatar_url || video.avatar_url || null)
    : (video.avatar_url || null);
  applyAvatarToElement(document.getElementById('playerAvatar'), avatarUrl, video.avatar || 'VC', video.avatar_bg || '#7c3aed');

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
    ? comments.map(c => {
      const safeAuthor = escapeHtml(c.author);
      return `
          <div class="comment-item">
            <div class="comment-top">
              <span class="comment-author clickable-creator" onclick="closePlayerModal(); openCreatorProfile('${safeAuthor}')" title="Ver canal de ${safeAuthor}">${safeAuthor}</span>
              <span class="comment-time">${escapeHtml(c.time)}</span>
            </div>
            <div class="comment-text">${escapeHtml(c.text)}</div>
          </div>
        `;
    }).join('')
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
  const player = document.getElementById('activeVideoPlayer');
  player.pause();
  player.src = '';
  player.removeAttribute('poster');
  player.querySelectorAll('track').forEach(t => t.remove());
  document.getElementById('ytCaptionOverlay')?.classList.add('hidden');
  closeYtSettingsMenu();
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
  document.getElementById('subtitleFileName').textContent = file.name;
  document.getElementById('btnClearSubtitle').classList.remove('hidden');
}

function clearSelectedSubtitle() {
  selectedSubtitleFile = null;
  const input = document.getElementById('subtitleFileInput');
  if (input) input.value = '';
  const nameLabel = document.getElementById('subtitleFileName');
  if (nameLabel) nameLabel.textContent = 'Nenhuma legenda selecionada';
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
        .upload(fileName, selectedFile, {
          cacheControl: '3600',
          upsert: false
        });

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
        .upload(thumbName, selectedThumbFile, {
          cacheControl: '3600',
          upsert: false
        });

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
          cacheControl: '3600',
          contentType: 'text/vtt',
          upsert: false
        });

      if (subError) {
        alert('Erro ao enviar a legenda (.vtt): ' + subError.message);
        return;
      }

      const { data: subPublicData } = db.storage.from('videos').getPublicUrl(subName);
      finalSubtitleUrl = subPublicData.publicUrl;
    }

    const avatarLetters = creatorHandle.replace('@', '').toUpperCase().slice(0, 2) || 'VC';
    const meta = currentUser.user_metadata || {};

    const { error: insertError } = await db
      .from('videos')
      .insert([{
        user_id: currentUser.id,
        title,
        creator: creatorHandle,
        avatar: avatarLetters,
        avatar_bg: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
        avatar_url: meta.avatar_url || null,
        banner_url: meta.banner_url || null,
        bio: meta.bio || '',
        socials: meta.socials || {},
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
    if (modalId === 'creatorProfileModal') closeCreatorProfileModal();
    if (modalId === 'channelAppearanceModal') closeChannelAppearanceModal();
  }
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

initYtPlayerListeners();
initAuth();
loadVideosFromSupabase();