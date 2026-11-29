const SUPABASE_URL = 'https://jvfeotcjggknulfwfcnu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_UxByfjj6Q2WYFHELI0oZlA_LKe1_AAh';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentTab = 'feed';
let selectedCategory = 'Todos';
let currentVideoId = null;
let pendingVideoUrl = '';
let selectedFile = null;

let currentUserHandle = localStorage.getItem('vibetube_handle') || '@voce_criador';
const followedCreators = new Set(JSON.parse(localStorage.getItem('vibetube_following') || '["@danzzz_beats"]'));
const likedVideoIds = new Set(JSON.parse(localStorage.getItem('vibetube_likes') || '[]'));

const fallbackVideos = [
  {
    id: 'demo-1',
    title: 'Criando Beat PluggnB Melódico no FL Studio 24 do Zero',
    creator: '@danzzz_beats',
    avatar: 'DZ',
    avatar_bg: 'linear-gradient(135deg, #ff2e63, #7c3aed)',
    category: 'Música & Beats',
    format: 'horizontal',
    duration: '08:42',
    views: '14,2 mil',
    timeAgo: 'em destaque',
    likes: 1280,
    video_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    description: 'Mostrando o processo completo de melodias no ZENOLOGY, 808 grave e mixagem limpa. #flstudio #pluggnb #beats',
    comments: [
      { author: '@lucas_prod', text: 'Esse timbre de synth ficou absurdo demais!', time: 'há 45 min' }
    ]
  },
  {
    id: 'demo-2',
    title: 'Melhores Jogadas & Gols no eFootball 27 — Modo Competitivo',
    creator: '@spfc_gamer',
    avatar: 'SG',
    avatar_bg: 'linear-gradient(135deg, #ef4444, #111827)',
    category: 'Games',
    format: 'horizontal',
    duration: '12:15',
    views: '29,8 mil',
    timeAgo: 'em destaque',
    likes: 2410,
    video_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    description: 'Compilado das melhores partidas da semana jogando no controle. #efootball #gaming',
    comments: []
  }
];

let videos = [...fallbackVideos];

function updateUserUI() {
  document.getElementById('navUserHandle').textContent = currentUserHandle;
  const clean = currentUserHandle.replace('@', '').toUpperCase();
  document.getElementById('navUserAvatar').textContent = clean.slice(0, 2) || 'VC';
  const postCreatorInput = document.getElementById('postCreator');
  if (postCreatorInput) postCreatorInput.value = currentUserHandle;
}

function changeCreatorName() {
  const novo = prompt('Digite seu @arroba de criador (ex: @danzzz):', currentUserHandle);
  if (novo && novo.trim()) {
    currentUserHandle = novo.trim().startsWith('@') ? novo.trim() : '@' + novo.trim();
    localStorage.setItem('vibetube_handle', currentUserHandle);
    updateUserUI();
    showToast(`Perfil atualizado para ${currentUserHandle}`);
  }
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

    const dbVideos = (data || []).map(row => ({
      ...row,
      timeAgo: formatTimeAgo(row.created_at),
      comments: Array.isArray(row.comments) ? row.comments : []
    }));

    videos = [...dbVideos, ...fallbackVideos];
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

function renderFeed() {
  const grid = document.getElementById('videoGrid');
  const list = getFilteredVideos(false);
  document.getElementById('videoCount').textContent = `${list.length} ${list.length === 1 ? 'vídeo' : 'vídeos'}`;

  if (list.length === 0) {
    grid.innerHTML = `<p style="color: var(--text-secondary); grid-column: 1/-1; padding: 30px 0;">Nenhum vídeo encontrado para este filtro.</p>`;
    return;
  }

  grid.innerHTML = list.map(v => {
    const isFollowing = followedCreators.has(v.creator);
    const isLiked = likedVideoIds.has(String(v.id));
    return `
      <article class="video-card">
        <div class="thumb-wrap" onclick="openPlayerModal('${v.id}')">
          <video src="${v.video_url}" muted preload="metadata"></video>
          <span class="badge-format">${v.format === 'vertical' ? '📱 CLIP 9:16' : '🎬 VÍDEO'}</span>
          <span class="badge-duration">${v.duration || '01:00'}</span>
        </div>
        <div class="card-body">
          <div class="card-top">
            <div class="avatar-circle" style="background: ${v.avatar_bg || '#7c3aed'}">${v.avatar || 'VC'}</div>
            <div class="card-title-group">
              <h3 class="card-title" onclick="openPlayerModal('${v.id}')">${v.title}</h3>
              <div class="card-creator-row">
                <span class="creator-tag">${v.creator}</span>
                <button class="mini-follow ${isFollowing ? 'following' : ''}" onclick="toggleFollow('${v.creator}')">
                  ${isFollowing ? 'Seguindo' : 'Seguir'}
                </button>
              </div>
            </div>
          </div>
          <div class="card-footer">
            <span>${v.views || '1'} views • ${v.timeAgo || 'agora'}</span>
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
    feed.innerHTML = `<p style="color: var(--text-secondary); text-align: center;">Nenhum clip vertical encontrado. Poste um vídeo no formato 9:16!</p>`;
    return;
  }

  feed.innerHTML = list.map(v => `
    <div class="clip-card">
      <video src="${v.video_url}" controls loop playsinline></video>
      <div class="clip-overlay">
        <div class="clip-info">
          <span class="badge-format" style="position:static;">${v.creator}</span>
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
        </div>
      </div>
    </div>
  `).join('');
}

function renderAll() {
  if (currentTab === 'clips') {
    renderClips();
  } else {
    renderFeed();
  }
}

async function toggleLike(id) {
  const strId = String(id);
  const video = videos.find(v => String(v.id) === strId);
  if (!video) return;

  const alreadyLiked = likedVideoIds.has(strId);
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

  if (!strId.startsWith('demo-')) {
    await db.from('videos').update({ likes: video.likes }).eq('id', video.id);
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
  player.src = video.video_url;
  player.play().catch(() => { });

  updatePlayerModalUI(video);
  document.getElementById('playerModal').classList.remove('hidden');
}

function updatePlayerModalUI(video) {
  document.getElementById('playerTitle').textContent = video.title;
  document.getElementById('playerCreator').textContent = video.creator;
  document.getElementById('playerAvatar').textContent = video.avatar || 'VC';
  document.getElementById('playerAvatar').style.background = video.avatar_bg || '#7c3aed';
  document.getElementById('playerStats').textContent = `${video.views || '1'} visualizações • ${video.timeAgo || 'agora'}`;
  document.getElementById('playerDescription').textContent = video.description || '';
  document.getElementById('playerLikesCount').textContent = video.likes || 0;

  const likeBtn = document.getElementById('playerLikeBtn');
  likeBtn.classList.toggle('liked', likedVideoIds.has(String(video.id)));

  const followBtn = document.getElementById('playerFollowBtn');
  const isFollowing = followedCreators.has(video.creator);
  followBtn.textContent = isFollowing ? 'Seguindo' : 'Seguir';
  followBtn.classList.toggle('following', isFollowing);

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
  const input = document.getElementById('commentInput');
  const text = input.value.trim();
  if (!text || currentVideoId === null) return;

  const video = videos.find(v => String(v.id) === String(currentVideoId));
  if (!video) return;

  const updatedComments = [
    {
      author: currentUserHandle,
      text,
      time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    },
    ...(video.comments || [])
  ];

  video.comments = updatedComments;
  input.value = '';
  updatePlayerModalUI(video);
  renderAll();

  if (!String(video.id).startsWith('demo-')) {
    const { error } = await db
      .from('videos')
      .update({ comments: updatedComments })
      .eq('id', video.id);

    if (error) {
      showToast('Erro ao salvar comentário no banco.');
      return;
    }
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
  currentVideoId = null;
  document.getElementById('playerModal').classList.add('hidden');
}

/* UPLOAD MODAL */
function openUploadModal() {
  updateUserUI();
  document.getElementById('uploadModal').classList.remove('hidden');
}

function closeUploadModal() {
  document.getElementById('uploadModal').classList.add('hidden');
  document.getElementById('uploadForm').reset();
  document.getElementById('uploadPreviewVideo').classList.add('hidden');
  document.getElementById('dropPlaceholder').classList.remove('hidden');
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
  const submitBtn = document.getElementById('btnPublishSubmit');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Enviando vídeo...';

  try {
    let creatorInput = document.getElementById('postCreator').value.trim() || currentUserHandle;
    if (!creatorInput.startsWith('@')) creatorInput = '@' + creatorInput;
    currentUserHandle = creatorInput;
    localStorage.setItem('vibetube_handle', currentUserHandle);
    updateUserUI();

    const title = document.getElementById('postTitle').value.trim();
    const format = document.getElementById('postFormat').value;
    const category = document.getElementById('postCategory').value;
    const description = document.getElementById('postTags').value.trim() || 'Publicado na comunidade VibeTube.';

    let finalVideoUrl = pendingVideoUrl || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';

    // Se o usuário escolheu um arquivo real do PC/celular, sobe para o bucket 'videos' do Supabase Storage
    if (selectedFile) {
      const ext = selectedFile.name.split('.').pop() || 'mp4';
      const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadError } = await db.storage
        .from('videos')
        .upload(fileName, selectedFile, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        alert('Erro ao enviar o arquivo para o Storage do Supabase: ' + uploadError.message + '\n\nVerifique se você criou o bucket público chamado "videos" e liberou as Policies no Storage.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publicar Agora';
        return;
      }

      const { data: publicData } = db.storage.from('videos').getPublicUrl(fileName);
      finalVideoUrl = publicData.publicUrl;
    }

    const avatarLetters = creatorInput.replace('@', '').toUpperCase().slice(0, 2) || 'VC';

    const { data: insertedRows, error: insertError } = await db
      .from('videos')
      .insert([{
        title,
        creator: creatorInput,
        avatar: avatarLetters,
        avatar_bg: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
        category,
        format,
        duration: format === 'vertical' ? '00:30' : '02:00',
        views: '1',
        likes: 1,
        video_url: finalVideoUrl,
        description,
        comments: []
      }])
      .select();

    if (insertError) {
      alert('Erro ao salvar no banco de dados: ' + insertError.message + '\n\nVerifique se você executou o comando SQL de criação da tabela "videos".');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Publicar Agora';
      return;
    }

    closeUploadModal();
    await loadVideosFromSupabase();
    switchTab(format === 'vertical' ? 'clips' : 'feed');
    showToast('Vídeo publicado online com sucesso!');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Publicar Agora';
  }
}

function closeModalOnBg(event, modalId) {
  if (event.target.id === modalId) {
    if (modalId === 'playerModal') closePlayerModal();
    if (modalId === 'uploadModal') closeUploadModal();
  }
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

updateUserUI();
loadVideosFromSupabase();