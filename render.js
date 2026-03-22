const state = {
  ratio: '1:1',
  client: null,
  concepts: null,
};

const els = {
  boardGrid: document.getElementById('boardGrid'),
  brandName: document.getElementById('brandName'),
  footerBrand: document.getElementById('footerBrand'),
  oneLiner: document.getElementById('oneLiner'),
  postCount: document.getElementById('postCount'),
  ratioButtons: [...document.querySelectorAll('.ratio-pill')],
  downloadAllBtn: document.getElementById('downloadAllBtn'),
};

async function loadData() {
  const [client, concepts] = await Promise.all([
    fetch('./client.json').then((res) => res.json()),
    fetch('./concepts.json').then((res) => res.json()),
  ]);

  state.client = client;
  state.concepts = concepts;

  applyBranding(client);
  renderBoard();
  bindEvents();
}

function applyBranding(client) {
  document.documentElement.style.setProperty('--primary', client.colors.primary);
  document.documentElement.style.setProperty('--secondary', client.colors.secondary);
  document.documentElement.style.setProperty('--accent', client.colors.accent);
  document.documentElement.style.setProperty('--font', `'${client.fonts.heading}', cursive`);

  document.title = `${client.brandName} Social Board`;
  els.brandName.textContent = client.brandName;
  els.footerBrand.textContent = client.brandName;
  els.oneLiner.textContent = client.positioning.oneLiner;
  els.postCount.textContent = flattenPosts().length;
}

function flattenPosts() {
  return state.concepts.varieties.flatMap((variety) =>
    variety.posts.map((post) => ({ ...post, variety: variety.name }))
  );
}

function renderBoard() {
  const posts = flattenPosts();
  els.boardGrid.innerHTML = posts.map((post) => renderTile(post)).join('');
}

function renderTile(post) {
  const content = renderContent(post);
  return `
    <article class="tile-shell" data-post-id="${post.id}">
      <section class="tile-card" id="tile-${post.id}" data-ratio="${state.ratio}" aria-label="Post ${post.id} preview">
        <div class="tile-inner">
          <div class="tile-header">
            <span class="tile-badge">${escapeHtml(post.variety)}</span>
            <span class="tile-id">Post ${post.id}</span>
          </div>
          <div class="tile-content">
            ${content}
          </div>
          <img class="tile-logo" src="./assets/logo.svg" alt="${escapeHtml(state.client.brandName)} logo" />
        </div>
      </section>
      <button class="tile-action" data-download-id="${post.id}">Download PNG</button>
    </article>
  `;
}

function renderContent(post) {
  const { content, layout } = post;

  if (layout === 'STAT_BIG_NUMBER') {
    return `
      <div class="stat-number">${escapeHtml(content.stat)}</div>
      <div class="stat-label">${escapeHtml(content.label)}</div>
      <div class="stat-subtext">${escapeHtml(content.subtext)}</div>
    `;
  }

  if (layout === 'QUOTE_TESTIMONIAL') {
    return `
      <div class="quote-wrap">
        <div class="quote-mark">“</div>
        <div class="quote-text">${escapeHtml(content.quote)}</div>
        <div class="quote-author">${escapeHtml(content.author)}</div>
        <div class="quote-role">${escapeHtml(content.title)}</div>
      </div>
    `;
  }

  if (layout === 'SERVICE_3_BULLETS') {
    return `
      <div class="service-title">${escapeHtml(content.title)}</div>
      <ul class="service-list">
        ${content.bullets
          .map((bullet) => `<li><span class="check">✓</span><span>${escapeHtml(stripCheck(bullet))}</span></li>`)
          .join('')}
      </ul>
    `;
  }

  return `<div>${escapeHtml(JSON.stringify(content))}</div>`;
}

function bindEvents() {
  els.ratioButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.ratio = button.dataset.ratio;
      updateRatioButtons();
      document.querySelectorAll('.tile-card').forEach((card) => {
        card.dataset.ratio = state.ratio;
      });
    });
  });

  els.boardGrid.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const id = target.dataset.downloadId;
    if (!id) return;

    await downloadTile(Number(id), target);
  });

  els.downloadAllBtn.addEventListener('click', downloadAll);
}

function updateRatioButtons() {
  els.ratioButtons.forEach((button) => {
    const active = button.dataset.ratio === state.ratio;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

async function captureTile(tile) {
  const canvas = await window.html2canvas(tile, {
    backgroundColor: '#ffffff',
    scale: 2,
    useCORS: true,
  });
  return canvas;
}

async function downloadTile(id, trigger) {
  const tile = document.getElementById(`tile-${id}`);
  if (!tile) return;

  const originalText = trigger.textContent;
  trigger.textContent = 'Rendering…';
  trigger.disabled = true;

  try {
    const canvas = await captureTile(tile);
    const link = document.createElement('a');
    link.download = `${slugify(state.client.brandName)}-post-${id}-${state.ratio.replace(':', 'x')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } finally {
    trigger.textContent = originalText;
    trigger.disabled = false;
  }
}

async function downloadAll() {
  const zip = new window.JSZip();
  const posts = flattenPosts();
  const originalText = els.downloadAllBtn.textContent;
  els.downloadAllBtn.textContent = 'Preparing ZIP…';
  els.downloadAllBtn.disabled = true;

  try {
    for (const post of posts) {
      const tile = document.getElementById(`tile-${post.id}`);
      const canvas = await captureTile(tile);
      const dataUrl = canvas.toDataURL('image/png');
      const base64 = dataUrl.split(',')[1];
      zip.file(`${slugify(state.client.brandName)}-post-${post.id}-${state.ratio.replace(':', 'x')}.png`, base64, { base64: true });
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.download = `${slugify(state.client.brandName)}-social-board-${state.ratio.replace(':', 'x')}.zip`;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } finally {
    els.downloadAllBtn.textContent = originalText;
    els.downloadAllBtn.disabled = false;
  }
}

function stripCheck(text) {
  return text.replace(/^✓\s*/, '');
}

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

loadData().catch((error) => {
  console.error('Failed to load board data', error);
  els.boardGrid.innerHTML = '<p>Unable to load board data.</p>';
});
