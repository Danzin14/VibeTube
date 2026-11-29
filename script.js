let currentTab = 'feed';
let selectedCategory = 'Todos';
let currentVideoId = null;
let pendingVideoUrl = '';

const followedCreators = new Set(['@danzzz_beats']);

const videos = [
  {
    id: 1,
    title: 'Criando Beat PluggnB Melódico no FL Studio 24 do Zero',
    creator: '@danzzz_beats',
    avatar: 'DZ',
    avatarBg: 'linear-gradient(135deg, #ff2e63, #7c3aed)',
    category: 'Música & Beats',
    format: 'horizontal',
    duration: '08:42',
    views: '14,2 mil',
    timeAgo: 'há 2 horas',
    likes: 1280,
    liked: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    description: 'Mostrando o processo completo de melodias no ZENOLOGY, 808 grave e mixagem limpa. #flstudio #pluggnb #beats #producaomusical',
    comments: [
      { author: '@lucas_prod', text: 'Esse timbre de synth ficou absurdo demais!', time: 'há 45 min' },
      { author: '@marina_vibe', text: 'Solta esse beat no YouTube ainda hoje!', time: 'há 18 min' }
    ]
  },
  {
    id: 2,
    title: 'Melhores Jogadas & Gols no eFootball 27 — Modo Competitivo',
    creator: '@spfc_gamer',
    avatar: 'SG',
    avatarBg: 'linear-gradient(135deg, #ef4444, #111827)',
    category: 'Games',
    format: 'horizontal',
    duration: '12:15',
    views: '29,8 mil',
    timeAgo: 'há 5 horas',
    likes: 2410,
    liked: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    description: 'Compilado das melhores partidas da semana jogando no controle. #efootball #gaming #futebolvirtual',
    comments: [
      { author: '@rafa_play', text: 'Que golaço de fora da área aos 4 minutos!', time: 'há 2 horas' }
    ]
  },
  {
    id: 3,
    title: 'Setup Minimalista 2026: Como Organizei Meu Canto de Estudos e Código',
    creator: '@dev_frontbr',
    avatar: 'DF',
    avatarBg: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
    category: 'Tecnologia',
    format: 'horizontal',
    duration: '06:19',
    views: '8,4 mil',
    timeAgo: 'há 1 dia',
    likes: 930,
    liked: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    description: 'Tour completo pelo meu ambiente de desenvolvimento front-end com VS Code, iluminação ambiente e dicas de produtividade. #setup #programacao #vscode',
    comments: [
      { author: '@ana_code', text: 'Ficou muito limpo e organizado!', time: 'há 10 horas' }
    ]
  },
  {
    id: 4,
    title: 'Pré-Treino Rápido em 3 Minutos Antes do Trabalho (Banana, Aveia e Creatina)',
    creator: '@shape_rotina',
    avatar: 'SR',
    avatarBg: 'linear-gradient(135deg, #10b981, #059669)',
    category: 'Esportes',
    format: 'vertical',
    duration: '00:58',
    views: '41,5 mil',
    timeAgo: 'há 3 horas',
    likes: 3890,
    liked: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
    description: 'Receita prática e barata para ter energia logo cedo e manter o foco no treino. #fitness #dieta #rotina',
    comments: [
      { author: '@pedro_fit', text: 'Tomo exatamente essa mistura todo dia!', time: 'há 1 hora' }
    ]
  },
  {
    id: 5,
    title: 'Role Noturno de Moto pela Cidade — Câmera no Capacete 60fps',
    creator: '@motovlog_bh',
    avatar: 'MB',
    avatarBg: 'linear-gradient(135deg, #f59e0b, #d97706)',
    category: 'Vlogs',
    format: 'vertical',
    duration: '00:45',
    views: '19,1 mil',
    timeAgo: 'há 6 horas',
    likes: 1750,
    liked: false,
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
    description: 'Testando a nova lente noturna no capacete. #motovlog #vlog #noite',
    comments: []
  }
];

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
      const matchTitle = v.title.toLowerCase().includes(query);
      const matchCreator = v.creator.toLowerCase().includes(query);
      const matchDesc = v.description.toLowerCase().includes(query);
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
    return `
      <article class="video-card">
        <div class="thumb-wrap" onclick="openPlayerModal(${v.id})">
          <video src="${v.videoUrl}" muted preload="metadata"></video>
          <span class="badge-format">${v.format === 'vertical' ? '📱 CLIP 9:16' : '🎬 VÍDEO'}</span>
          <span class="badge-duration">${v.duration}</span>
        </div>
        <div class="card-body">
          <div class="card-top">
            <div class="avatar-circle" style="background: ${v.avatarBg}">${v.avatar}</div>
            <div class="card-title-group">
              <h3 class="card-title" onclick="openPlayerModal(${v.id})">${v.title}</h3>
              <div class="card-creator-row">
                <span class="creator-tag">${v.creator}</span>
                <button class="mini-follow ${isFollowing ? 'following' : ''}" onclick="toggleFollow('${v.creator}')">
                  ${isFollowing ? 'Seguindo' : 'Seguir'}
                </button>
              </div>
            </div>
          </div>
          <div class="card-footer">
            <span>${v.views} views • ${v.timeAgo}</span>
            <div class="card-interactions">
              <button class="${v.liked ? 'liked' : ''}" onclick="toggleLike(${v.id})">❤️ ${v.likes}</button>
              <button onclick="openPlayerModal(${v.id})">💬 ${v.comments.length}</button>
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
      <video src="${v.videoUrl}" controls loop playsinline></video>
      <div class="clip-overlay">
        <div class="clip-info">
          <span class="badge-format" style="position:static;">${v.creator}</span>
          <h3>${v.title}</h3>
          <p>${v.description}</p>
        </div>
        <div class="clip-sidebar">
          <button class="clip-action" onclick="toggleLike(${v.id})">
            ❤️
            <span>${v.likes}</span>
          </button>
          <button class="clip-action" onclick="openPlayerModal(${v.id})">
            💬
            <span>${v.comments.length}</span>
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

function toggleLike(id) {
  const video = videos.find(v => v.id === id);
  if (!video) return;
  video.liked = !video.liked;
  video.likes += video.liked ? 1 : -1;
  renderAll();
  if (currentVideoId === id) updatePlayerModalUI(video);
}

function toggleFollow(creator) {
  if (followedCreators.has(creator)) {
    followedCreators.delete(creator);
    showToast(`Você deixou de seguir ${creator}`);
  } else {
    followedCreators.add(creator);
    showToast(`Agora você segue ${creator}`);
  }
  renderAll();
  if (currentVideoId) {
    const v = videos.find(item => item.id === currentVideoId);
    if (v) updatePlayerModalUI(v);
  }
}

function openPlayerModal(id) {
  const video = videos.find(v => v.id === id);
  if (!video) return;
  currentVideoId = id;

  const player = document.getElementById('activeVideoPlayer');
  player.src = video.videoUrl;
  player.play().catch(() => {});

  updatePlayerModalUI(video);
  document.getElementById('playerModal').classList.remove('hidden');
}

function updatePlayerModalUI(video) {
  document.getElementById('playerTitle').textContent = video.title;
  document.getElementById('playerCreator').textContent = video.creator;
  document.getElementById('playerAvatar').textContent = video.avatar;
  document.getElementById('playerAvatar').style.background = video.avatarBg;
  document.getElementById('playerStats').textContent = `${video.views} visualizações • ${video.timeAgo}`;
  document.getElementById('playerDescription').textContent = video.description;
  document.getElementById('playerLikesCount').textContent = video.likes;

  const likeBtn = document.getElementById('playerLikeBtn');
  likeBtn.classList.toggle('liked', video.liked);

  const followBtn = document.getElementById('playerFollowBtn');
  const isFollowing = followedCreators.has(video.creator);
  followBtn.textContent = isFollowing ? 'Seguindo' : 'Seguir';
  followBtn.classList.toggle('following', isFollowing);

  document.getElementById('commentsCount').textContent = `(${video.comments.length})`;
  const listEl = document.getElementById('commentsList');
  listEl.innerHTML = video.comments.length
    ? video.comments.map(c => `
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
  if (currentVideoId) toggleLike(currentVideoId);
}

function toggleFollowCurrent() {
  const video = videos.find(v => v.id === currentVideoId);
  if (video) toggleFollow(video.creator);
}

function submitComment(e) {
  e.preventDefault();
  const input = document.getElementById('commentInput');
  const text = input.value.trim();
  if (!text || !currentVideoId) return;

  const video = videos.find(v => v.id === currentVideoId);
  video.comments.unshift({
    author: '@voce_criador',
    text,
    time: 'agora mesmo'
  });

  input.value = '';
  updatePlayerModalUI(video);
  renderAll();
  showToast('Comentário publicado!');
}

function shareCurrentVideo() {
  showToast('Link do vídeo copiado para a área de transferência!');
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
  document.getElementById('uploadModal').classList.remove('hidden');
}

function closeUploadModal() {
  document.getElementById('uploadModal').classList.add('hidden');
  document.getElementById('uploadForm').reset();
  document.getElementById('uploadPreviewVideo').classList.add('hidden');
  document.getElementById('dropPlaceholder').classList.remove('hidden');
  pendingVideoUrl = '';
}

function previewSelectedVideo(event) {
  const file = event.target.files[0];
  if (!file) return;
  pendingVideoUrl = URL.createObjectURL(file);
  showPreviewPlayer(pendingVideoUrl);
}

function useSampleVideo(url) {
  pendingVideoUrl = url;
  showPreviewPlayer(url);
  showToast('Vídeo de demonstração carregado!');
}

function showPreviewPlayer(url) {
  const preview = document.getElementById('uploadPreviewVideo');
  preview.src = url;
  preview.classList.remove('hidden');
  document.getElementById('dropPlaceholder').classList.add('hidden');
}

function handlePublishVideo(e) {
  e.preventDefault();
  const title = document.getElementById('postTitle').value.trim();
  const format = document.getElementById('postFormat').value;
  const category = document.getElementById('postCategory').value;
  const description = document.getElementById('postTags').value.trim() || 'Publicado na comunidade VibeTube.';

  const finalUrl = pendingVideoUrl || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';

  const newPost = {
    id: Date.now(),
    title,
    creator: '@voce_criador',
    avatar: 'VC',
    avatarBg: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
    category,
    format,
    duration: format === 'vertical' ? '00:30' : '04:15',
    views: '1',
    timeAgo: 'agora mesmo',
    likes: 1,
    liked: true,
    videoUrl: finalUrl,
    description,
    comments: []
  };

  videos.unshift(newPost);
  closeUploadModal();
  switchTab(format === 'vertical' ? 'clips' : 'feed');
  showToast('Seu vídeo foi publicado no feed!');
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
  window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 3000);
}

renderFeed();
