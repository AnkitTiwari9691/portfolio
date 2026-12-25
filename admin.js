(() => {
  const LOCAL_ADMIN_KEY = 'portfolio_local_admin';
  const LOCAL_SESSION_KEY = 'portfolio_local_session';
  const LOCAL_CONTENT_KEY = 'portfolio_local_content';
  const SPRING_BOOT_MIGRATION_KEY = 'portfolio_migration_springboot_v1';
  const CERTS_MIGRATION_KEY = 'portfolio_migration_certs_v1';
  const SAFE_IMAGE_DATA_URL = /^\s*data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i;
  const SAFE_PDF_DATA_URL = /^\s*data:application\/pdf;base64,[a-z0-9+/=\s]+$/i;
  const SAFE_DOC_DATA_URL = /^\s*data:application\/(vnd\.openxmlformats-officedocument\.wordprocessingml\.document|msword);base64,[a-z0-9+/=\s]+$/i;
  const DANGEROUS_URL = /^\s*(javascript|data|vbscript):/i;
  const MAX_LOCAL_PDF_BYTES = 2.5 * 1024 * 1024;
  const DEFAULT_RESUME_URL = 'assets/Ankit_Tiwari_Resume_Portfolio_Theme.docx';
  const CERT_ICONS = ['✳', '◈', '⌁', '⌘'];

  const cfg = window.PORTFOLIO_CMS || {};

  const login = document.querySelector('#login-panel');
  const editor = document.querySelector('#editor-panel');
  const loginEyebrow = document.querySelector('#login-eyebrow');
  const loginDescription = document.querySelector('#login-description');
  const loginHelper = document.querySelector('#login-helper');
  const loginSubmit = document.querySelector('#login-submit');
  const resetLocalAuthBtn = document.querySelector('#reset-local-auth');
  const loginForm = document.querySelector('#login-form');
  const emailInput = document.querySelector('#admin-email');
  const passwordInput = document.querySelector('#admin-password');
  const status = document.querySelector('#login-status');

  const editorEyebrow = document.querySelector('#editor-eyebrow');
  const editorHint = document.querySelector('#editor-hint');
  const saveButton = document.querySelector('#save-button');
  const resetContentButton = document.querySelector('#reset-content-button');
  const logoutButton = document.querySelector('#logout-button');
  const saveStatus = document.querySelector('#save-status');
  const toastEl = document.querySelector('#admin-toast');

  let portfolioDoc = null;
  let toastTimer = null;
  const getPreviewDoc = () => portfolioDoc;

  function isSafeMediaUrl(value, allowRasterDataUrl = false, allowPdfDataUrl = false, allowDocDataUrl = false) {
    if (!value) return true;
    if (allowRasterDataUrl && SAFE_IMAGE_DATA_URL.test(value)) return true;
    if (allowPdfDataUrl && SAFE_PDF_DATA_URL.test(value)) return true;
    if (allowDocDataUrl && SAFE_DOC_DATA_URL.test(value)) return true;
    return !DANGEROUS_URL.test(value);
  }

  function isImageMedia(value) {
    const clean = (value || '').trim();
    return SAFE_IMAGE_DATA_URL.test(clean) || /\.(png|jpe?g|webp|gif)([?#].*)?$/i.test(clean);
  }

  function isPdfMedia(value) {
    const clean = (value || '').trim();
    return SAFE_PDF_DATA_URL.test(clean) || /\.pdf([?#].*)?$/i.test(clean);
  }

  function isDocMedia(value) {
    const clean = (value || '').trim();
    return SAFE_DOC_DATA_URL.test(clean) || /\.(docx?|rtf)([?#].*)?$/i.test(clean);
  }

  function fileNameFromUrl(value) {
    const clean = (value || '').trim();
    if (!clean || clean.startsWith('data:')) return '';
    const withoutQuery = clean.split(/[?#]/)[0];
    return withoutQuery.split('/').pop() || '';
  }

  function inferExtensionFromDataUrl(dataUrl, fallbackName) {
    const match = String(dataUrl || '').match(/^data:([^;]+);/i);
    const mime = match ? match[1].toLowerCase() : '';
    const extMap = {
      'image/webp': '.webp',
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/gif': '.gif',
      'application/pdf': '.pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
      'application/msword': '.doc'
    };
    const ext = extMap[mime];
    if (!ext) return fallbackName;
    const base = fallbackName.replace(/\.[^.]+$/, '') || 'file';
    return `${base}${ext}`;
  }

  function cleanFileName(name, fallback = 'certificate.pdf') {
    return (name || fallback).replace(/[<>:"/\\|?*]+/g, '_').trim() || fallback;
  }

  function setSaveStatus(message, state = '') {
    saveStatus.textContent = message;
    saveStatus.classList.toggle('is-saved', state === 'saved');
    saveStatus.classList.toggle('is-error', state === 'error');
    if (toastEl && (state === 'saved' || state === 'error')) {
      toastEl.textContent = state === 'saved' ? `✓ ${message}` : `! ${message}`;
      toastEl.classList.toggle('is-saved', state === 'saved');
      toastEl.classList.toggle('is-error', state === 'error');
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
    }
  }

  function readTextWithoutChildren(element, skipSelector) {
    if (!element) return '';
    return [...element.childNodes]
      .filter(node => !(node.nodeType === 1 && skipSelector && node.matches(skipSelector)))
      .map(node => node.textContent)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function sanitizeSubtree(root) {
    root.querySelectorAll('script,iframe,object,embed').forEach(node => node.remove());
    root.querySelectorAll('*').forEach(node => {
      [...node.attributes].forEach(attr => {
        if (/^on/i.test(attr.name)) node.removeAttribute(attr.name);
        if (attr.name === 'src') {
          if (!isSafeMediaUrl(attr.value, node.tagName === 'IMG', false)) node.removeAttribute(attr.name);
        } else if (attr.name === 'href' || attr.name === 'data-verify') {
          if (!isSafeMediaUrl(attr.value, false, false)) node.removeAttribute(attr.name);
        } else if (attr.name === 'data-image') {
          if (!isSafeMediaUrl(attr.value, true, false)) node.removeAttribute(attr.name);
        } else if (attr.name === 'data-file') {
          if (!isSafeMediaUrl(attr.value, false, true, true)) node.removeAttribute(attr.name);
        }
      });
    });
  }

  function copySafe(doc, selector) {
    const source = doc.querySelector(selector);
    if (!source) return '';
    const clone = source.cloneNode(true);
    clone.removeAttribute('contenteditable');
    clone.classList.remove('cms-editing');
    clone.querySelectorAll('[contenteditable]').forEach(node => node.removeAttribute('contenteditable'));
    sanitizeSubtree(clone);
    return clone.outerHTML;
  }

  function applyContentToDoc(doc, content) {
    if (!doc || !content || typeof content !== 'object') return;
    for (const region of ['header', 'main', 'footer']) {
      if (typeof content[region] !== 'string') continue;
      const target = doc.querySelector(region);
      const template = doc.createElement('template');
      template.innerHTML = content[region];
      sanitizeSubtree(template.content);
      if (target && template.content.firstElementChild) {
        target.replaceWith(template.content.firstElementChild);
      }
    }
  }

  function collectPortfolioContent(doc) {
    return {
      header: copySafe(doc, 'header'),
      main: copySafe(doc, 'main'),
      footer: copySafe(doc, 'footer')
    };
  }

  const syncCallbacks = [];
  const resetCallbacks = [];
  const flushCallbacks = [];

  const GITHUB_TOKEN_KEY = 'portfolio_github_token';

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  function getGitHubToken({ forcePrompt = false } = {}) {
    let token = forcePrompt ? '' : (sessionStorage.getItem(GITHUB_TOKEN_KEY) || '');
    if (!token) {
      token = (window.prompt(
        'Paste a GitHub token with Contents: Read and write access to the portfolio repo. It stays in this browser tab only.'
      ) || '').trim();
      if (token) sessionStorage.setItem(GITHUB_TOKEN_KEY, token);
    }
    return token;
  }

  async function publishContentToGitHub(content) {
    const gh = (window.PORTFOLIO_CMS || {}).github;
    if (!gh || !gh.owner || !gh.repo) throw new Error('GitHub publishing is not configured in assets/cms-config.js.');
    let token = getGitHubToken();
    if (!token) throw new Error('No GitHub token entered, so the change was not published.');

    const url = `https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${gh.path}`;
    const request = (method, body) => fetch(method === 'GET' ? `${url}?ref=${encodeURIComponent(gh.branch)}` : url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    });

    let current = await request('GET');
    if (current.status === 401 || current.status === 403) {
      sessionStorage.removeItem(GITHUB_TOKEN_KEY);
      throw new Error('GitHub rejected the token. Save again and paste a valid token.');
    }
    let sha;
    if (current.ok) sha = (await current.json()).sha;
    else if (current.status !== 404) throw new Error(`Could not read ${gh.path} from GitHub (${current.status}).`);

    const response = await request('PUT', {
      message: 'Update portfolio content from admin',
      content: utf8ToBase64(JSON.stringify(content, null, 2)),
      branch: gh.branch,
      ...(sha ? { sha } : {})
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`GitHub did not accept the change (${response.status}). ${detail.slice(0, 160)}`);
    }
  }

  function downloadContentJson(content) {
    const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'content.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function fetchSharedContent() {
    try {
      const cfg = window.PORTFOLIO_CMS || {};
      const source = cfg.contentUrl || 'content.json';
      const response = await fetch(`${source}${source.includes('?') ? '&' : '?'}ts=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  }

  async function persistChanges(successMessage = 'Changes saved.') {
    const doc = getPreviewDoc();
    if (!doc) {
      setSaveStatus('Portfolio data is still loading.', 'error');
      return false;
    }
    const content = collectPortfolioContent(doc);

    try {
      localStorage.setItem(LOCAL_CONTENT_KEY, JSON.stringify(content));
      setSaveStatus(successMessage, 'saved');
      return true;
    } catch {
      setSaveStatus('Could not save: browser storage limit reached (try smaller images).', 'error');
      return false;
    }
  }

  function readAndCompressImage(file, maxDimension = 1200) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Please choose a valid image file.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.onload = () => {
        const rawDataUrl = String(reader.result || '');
        if (file.type === 'image/gif' && rawDataUrl.length < 450000) {
          resolve(rawDataUrl);
          return;
        }
        const img = new Image();
        img.onerror = () => reject(new Error('Could not decode the selected image.'));
        img.onload = () => {
          const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webpUrl = canvas.toDataURL('image/webp', 0.84);
          const candidate = webpUrl.startsWith('data:image/webp') ? webpUrl : canvas.toDataURL('image/jpeg', 0.84);
          if (SAFE_IMAGE_DATA_URL.test(rawDataUrl) && rawDataUrl.length <= candidate.length && scale === 1) {
            resolve(rawDataUrl);
          } else {
            resolve(candidate);
          }
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function createImageField({ fileInput, urlInput, clearBtn, previewBox, maxDimension = 1200 }) {
    const previewImg = previewBox.querySelector('img');
    const syncPreview = value => {
      const clean = (value || '').trim();
      const valid = clean && isSafeMediaUrl(clean, true);
      if (valid) {
        previewImg.src = clean;
        previewBox.hidden = false;
        clearBtn.hidden = false;
      } else {
        previewImg.removeAttribute('src');
        previewBox.hidden = true;
        clearBtn.hidden = !clean;
      }
    };

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        setSaveStatus('Processing image…');
        const dataUrl = await readAndCompressImage(file, maxDimension);
        urlInput.value = dataUrl;
        syncPreview(dataUrl);
        setSaveStatus('Image ready — click button to apply.');
      } catch (err) {
        setSaveStatus(err.message || 'Could not load image.', 'error');
      }
    });

    urlInput.addEventListener('input', () => syncPreview(urlInput.value));
    clearBtn.addEventListener('click', () => {
      urlInput.value = '';
      syncPreview('');
    });

    return {
      get: () => {
        const val = urlInput.value.trim();
        return isSafeMediaUrl(val, true) ? val : '';
      },
      set: value => {
        urlInput.value = value || '';
        syncPreview(value || '');
      }
    };
  }

  function readBinaryFileAsDataUrl(file, { mime, safePattern, label, sizeError }) {
    if (file.size > MAX_LOCAL_PDF_BYTES) {
      return Promise.reject(new Error(sizeError));
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Could not read the selected ${label}.`));
      reader.onload = () => {
        let dataUrl = String(reader.result || '');
        if (/^data:(?:application\/octet-stream)?;base64,/i.test(dataUrl) && mime) {
          dataUrl = dataUrl.replace(/^data:[^;]*;base64,/i, `data:${mime};base64,`);
        }
        if (!safePattern.test(dataUrl)) {
          reject(new Error(`Please choose a valid ${label} file.`));
          return;
        }
        resolve(dataUrl);
      };
      reader.readAsDataURL(file);
    });
  }

  async function readUploadedMediaFile(file, { allowDoc = false, maxDimension = 1400, defaultBaseName = 'file' } = {}) {
    if (!file) throw new Error('No file selected.');
    const name = file.name || '';
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name);
    if (isPdf) {
      const url = await readBinaryFileAsDataUrl(file, {
        mime: 'application/pdf',
        safePattern: SAFE_PDF_DATA_URL,
        label: 'PDF',
        sizeError: 'PDF is over 2.5 MB for local browser storage. Try a smaller PDF or upload an image scan.'
      });
      return { kind: 'pdf', url, fileName: cleanFileName(name, `${defaultBaseName}.pdf`) };
    }

    const isDocx = file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || /\.docx$/i.test(name);
    const isDoc = file.type === 'application/msword' || /\.doc$/i.test(name);
    if (allowDoc && (isDocx || isDoc)) {
      const mime = isDocx
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/msword';
      const url = await readBinaryFileAsDataUrl(file, {
        mime,
        safePattern: SAFE_DOC_DATA_URL,
        label: 'Word document',
        sizeError: 'Document is over 2.5 MB for local browser storage. Try a smaller file or upload an image/PDF.'
      });
      return { kind: 'doc', url, fileName: cleanFileName(name, `${defaultBaseName}.${isDocx ? 'docx' : 'doc'}`) };
    }

    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)) {
      const url = await readAndCompressImage(file, maxDimension);
      const cleaned = cleanFileName(name, `${defaultBaseName}.webp`);
      return {
        kind: 'image',
        url,
        fileName: inferExtensionFromDataUrl(url, cleaned)
      };
    }

    throw new Error(
      allowDoc
        ? 'Please choose an image (PNG, JPG, WebP, GIF), PDF, or Word document (DOCX/DOC).'
        : 'Please choose an image (PNG, JPG, WebP, GIF) or PDF file.'
    );
  }

  function readCertificateFile(file) {
    return readUploadedMediaFile(file, { allowDoc: false, maxDimension: 1400, defaultBaseName: 'certificate' });
  }

  function readResumeFile(file) {
    return readUploadedMediaFile(file, { allowDoc: true, maxDimension: 1600, defaultBaseName: 'Ankit_Tiwari_Resume' });
  }

  function createManagerItem({ title, subtitle, thumbUrl, onUpload, uploadAccept, onEdit, onDelete }) {
    const row = document.createElement('div');
    row.className = 'manager-item';

    const info = document.createElement('div');
    info.className = 'manager-item-info';
    if (thumbUrl && isSafeMediaUrl(thumbUrl, true)) {
      const thumb = document.createElement('img');
      thumb.className = 'manager-thumb';
      thumb.src = thumbUrl;
      thumb.alt = title;
      info.append(thumb);
    }

    const text = document.createElement('div');
    text.className = 'manager-item-text';
    const titleEl = document.createElement('span');
    titleEl.className = 'manager-item-title';
    titleEl.textContent = title;
    const subEl = document.createElement('span');
    subEl.className = 'manager-item-sub';
    subEl.textContent = subtitle;
    text.append(titleEl, subEl);
    info.append(text);

    const actions = document.createElement('div');
    actions.className = 'manager-item-actions';

    if (onUpload) {
      const uploadLabel = document.createElement('label');
      uploadLabel.className = 'mini-btn mini-btn-upload';
      uploadLabel.textContent = 'Upload';
      const uploadInput = document.createElement('input');
      uploadInput.type = 'file';
      uploadInput.accept = uploadAccept || 'image/png,image/jpeg,image/webp,image/gif,application/pdf';
      uploadInput.hidden = true;
      uploadInput.addEventListener('change', () => {
        const file = uploadInput.files?.[0];
        uploadInput.value = '';
        if (file) onUpload(file);
      });
      uploadLabel.append(uploadInput);
      actions.append(uploadLabel);
    }

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'mini-btn';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', onEdit);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-btn mini-btn-danger';
    delBtn.textContent = 'Remove';
    delBtn.addEventListener('click', onDelete);

    actions.append(editBtn, delBtn);
    row.append(info, actions);
    return row;
  }

  // Tabs
  const tabButtons = [...document.querySelectorAll('.tab-btn')];
  const tabPanels = [...document.querySelectorAll('.tab-panel')];
  const switchTab = tabName => {
    tabButtons.forEach(btn => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    tabPanels.forEach(panel => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
  };
  tabButtons.forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // Section visibility toggles
  const sectionToggles = [...document.querySelectorAll('[data-section-toggle]')];
  sectionToggles.forEach(toggle => {
    toggle.addEventListener('change', async () => {
      const doc = getPreviewDoc();
      const id = toggle.dataset.sectionToggle;
      if (!doc || !id) return;
      const section = doc.querySelector(`#${id}`);
      const navLink = doc.querySelector(`.site-nav a[href="#${id}"]`);
      const visible = toggle.checked;
      if (section) section.hidden = !visible;
      if (navLink) navLink.hidden = !visible;
      await persistChanges(visible ? `Shown ${id} section.` : `Hidden ${id} section.`);
    });
  });
  syncCallbacks.push(doc => {
    sectionToggles.forEach(toggle => {
      const section = doc.querySelector(`#${toggle.dataset.sectionToggle}`);
      if (section) toggle.checked = !section.hidden;
    });
  });

  // 1. HERO & HEADER MANAGER
  (() => {
    const heroCopyForm = document.querySelector('#hero-copy-form');
    const eyebrowInput = document.querySelector('#hero-eyebrow');
    const titleMainInput = document.querySelector('#hero-title-main');
    const titleAccentInput = document.querySelector('#hero-title-accent');
    const introInput = document.querySelector('#hero-intro');
    const ctaTextInput = document.querySelector('#hero-cta-text');
    const ctaUrlInput = document.querySelector('#hero-cta-url');

    const heroResumeForm = document.querySelector('#hero-resume-form');
    const resumeTextInput = document.querySelector('#hero-resume-text');
    const resumeFileInput = document.querySelector('#hero-resume-file');
    const resumeDefaultBtn = document.querySelector('#hero-resume-default');
    const resumeClearBtn = document.querySelector('#hero-resume-clear');
    const resumeUrlInput = document.querySelector('#hero-resume-url');
    const resumeImgBox = document.querySelector('#hero-resume-preview');
    const resumeImgEl = resumeImgBox.querySelector('img');
    const resumeFilePill = document.querySelector('#hero-resume-file-pill');
    const resumeFileNameEl = document.querySelector('#hero-resume-file-name');
    let resumeFileName = '';

    const socialList = document.querySelector('#social-list');
    const socialCount = document.querySelector('#social-count');
    const socialForm = document.querySelector('#social-form');
    const socialEditIndex = document.querySelector('#social-edit-index');
    const socialLabelInput = document.querySelector('#social-label');
    const socialUrlInput = document.querySelector('#social-url');
    const socialSubmit = document.querySelector('#social-submit');
    const socialCancel = document.querySelector('#social-cancel');

    const heroPhotoForm = document.querySelector('#hero-photo-form');
    const heroAltInput = document.querySelector('#hero-image-alt');
    const heroImageField = createImageField({
      fileInput: document.querySelector('#hero-image-file'),
      urlInput: document.querySelector('#hero-image-url'),
      clearBtn: document.querySelector('#hero-image-clear'),
      previewBox: document.querySelector('#hero-image-preview'),
      maxDimension: 900
    });

    const resetSocialForm = () => {
      socialEditIndex.value = '';
      socialForm.reset();
      socialSubmit.textContent = '+ Add social link';
      socialCancel.hidden = true;
    };
    resetCallbacks.push(resetSocialForm);
    socialCancel.addEventListener('click', resetSocialForm);

    const syncSocials = doc => {
      socialList.innerHTML = '';
      const links = [...doc.querySelectorAll('#home .hero-social a')];
      socialCount.textContent = `${links.length} total`;
      if (!links.length) {
        socialList.innerHTML = '<p class="manager-empty">No social links yet.</p>';
        return;
      }
      links.forEach((link, idx) => {
        const label = readTextWithoutChildren(link, 'span');
        const href = link.getAttribute('href') || '';
        socialList.append(createManagerItem({
          title: label || `Link ${idx + 1}`,
          subtitle: href,
          onEdit: () => {
            socialEditIndex.value = String(idx);
            socialLabelInput.value = label;
            socialUrlInput.value = href;
            socialSubmit.textContent = 'Save link';
            socialCancel.hidden = false;
            socialLabelInput.focus();
          },
          onDelete: async () => {
            const container = link.parentElement;
            link.remove();
            if (container) {
              const remaining = [...container.querySelectorAll('a')];
              container.replaceChildren();
              remaining.forEach((item, i) => {
                if (i > 0) {
                  const div = doc.createElement('span');
                  div.className = 'social-divider';
                  container.append(div);
                }
                container.append(item);
              });
            }
            if (socialEditIndex.value === String(idx)) resetSocialForm();
            syncSocials(doc);
            await persistChanges('Social link removed.');
          }
        }));
      });
    };

    const syncResumeMediaPreview = (value, fileName = '') => {
      const clean = (value || '').trim();
      const displayName = fileName || (clean.startsWith('data:') ? resumeFileName : fileNameFromUrl(clean)) || resumeFileName;
      resumeFileName = clean ? displayName : '';
      resumeDefaultBtn.hidden = clean === DEFAULT_RESUME_URL;
      resumeClearBtn.hidden = !clean;

      if (clean && isPdfMedia(clean) && isSafeMediaUrl(clean, false, true, false)) {
        resumeImgEl.removeAttribute('src');
        resumeImgBox.hidden = true;
        resumeFileNameEl.textContent = `PDF attached: ${displayName || 'resume.pdf'}`;
        resumeFilePill.hidden = false;
      } else if (clean && isDocMedia(clean) && isSafeMediaUrl(clean, false, false, true)) {
        resumeImgEl.removeAttribute('src');
        resumeImgBox.hidden = true;
        resumeFileNameEl.textContent = `Word document: ${displayName || 'resume.docx'}`;
        resumeFilePill.hidden = false;
      } else if (clean && isImageMedia(clean) && isSafeMediaUrl(clean, true, false, false)) {
        resumeImgEl.src = clean;
        resumeImgBox.hidden = false;
        resumeFilePill.hidden = true;
      } else if (clean && isSafeMediaUrl(clean, false, false, false)) {
        resumeImgEl.removeAttribute('src');
        resumeImgBox.hidden = true;
        resumeFileNameEl.textContent = `Link attached: ${clean}`;
        resumeFilePill.hidden = false;
      } else {
        resumeImgEl.removeAttribute('src');
        resumeImgBox.hidden = true;
        resumeFilePill.hidden = true;
      }
    };

    const setResumeMedia = (value, fileName = '') => {
      resumeFileName = fileName;
      resumeUrlInput.value = value || '';
      syncResumeMediaPreview(value || '', fileName);
    };

    resumeFileInput.addEventListener('change', async () => {
      const file = resumeFileInput.files?.[0];
      resumeFileInput.value = '';
      if (!file) return;
      try {
        setSaveStatus('Processing resume file…');
        const uploaded = await readResumeFile(file);
        setResumeMedia(uploaded.url, uploaded.fileName);
        setSaveStatus(
          uploaded.kind === 'image'
            ? 'Resume image ready — click Update resume to apply.'
            : 'Resume file ready — click Update resume to apply.'
        );
      } catch (err) {
        setSaveStatus(err.message || 'Could not load resume file.', 'error');
      }
    });

    resumeUrlInput.addEventListener('input', () => {
      resumeFileName = '';
      syncResumeMediaPreview(resumeUrlInput.value);
    });
    resumeDefaultBtn.addEventListener('click', () => {
      setResumeMedia(DEFAULT_RESUME_URL, fileNameFromUrl(DEFAULT_RESUME_URL));
      setSaveStatus('Default DOCX selected — click Update resume to apply.');
    });
    resumeClearBtn.addEventListener('click', () => {
      setResumeMedia('', '');
      setSaveStatus('Resume cleared — click Update resume to apply.');
    });

    const getResumeButton = doc =>
      doc?.querySelector('#home .hero-actions a[data-resume-link], #home .hero-actions a[download], #home .hero-actions .button-quiet');

    const applyHeroCopy = () => {
      const doc = getPreviewDoc();
      if (!doc) return false;
      const ctaUrl = ctaUrlInput.value.trim();
      if (!isSafeMediaUrl(ctaUrl, false)) {
        setSaveStatus('Please enter a valid header CTA link.', 'error');
        return false;
      }

      const eyebrow = doc.querySelector('#home .hero-copy > .eyebrow');
      if (eyebrow && eyebrowInput.value.trim()) {
        const dot = eyebrow.querySelector('.status-dot') || doc.createElement('span');
        dot.className = 'status-dot';
        eyebrow.replaceChildren(dot, doc.createTextNode(` ${eyebrowInput.value.trim()}`));
      }

      const titleEl = doc.querySelector('#hero-title');
      if (titleEl && (titleMainInput.value.trim() || titleAccentInput.value.trim())) {
        const accent = doc.createElement('span');
        accent.className = 'gradient-text';
        accent.textContent = titleAccentInput.value.trim();
        titleEl.replaceChildren(doc.createTextNode(titleMainInput.value.trim()), doc.createElement('br'), accent);
      }

      const introEl = doc.querySelector('#home .hero-intro');
      if (introEl && introInput.value.trim()) introEl.textContent = introInput.value.trim();

      const ctaEl = doc.querySelector('.site-header .header-cta');
      if (ctaEl && ctaTextInput.value.trim()) {
        const arrow = doc.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        ctaEl.replaceChildren(doc.createTextNode(`${ctaTextInput.value.trim()} `), arrow);
        if (ctaUrl) ctaEl.setAttribute('href', ctaUrl);
      }
      return true;
    };

    const applyHeroResume = () => {
      const doc = getPreviewDoc();
      const resumeEl = getResumeButton(doc);
      if (!doc || !resumeEl) return false;

      const rawMedia = resumeUrlInput.value.trim();
      const isImgData = SAFE_IMAGE_DATA_URL.test(rawMedia);
      const isPdfData = SAFE_PDF_DATA_URL.test(rawMedia);
      const isDocData = SAFE_DOC_DATA_URL.test(rawMedia);

      if (rawMedia && !isSafeMediaUrl(rawMedia, true, true, true)) {
        setSaveStatus('Please enter a valid resume image, PDF, DOCX, or URL.', 'error');
        return false;
      }

      const label = resumeTextInput.value.trim() || 'Download resume';
      const arrow = doc.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      resumeEl.replaceChildren(doc.createTextNode(`${label} `), arrow);
      resumeEl.dataset.resumeLink = 'true';

      delete resumeEl.dataset.image;
      delete resumeEl.dataset.file;
      delete resumeEl.dataset.filename;
      resumeEl.removeAttribute('download');
      resumeEl.removeAttribute('target');
      resumeEl.removeAttribute('rel');

      if (!rawMedia) {
        resumeEl.hidden = true;
        resumeEl.setAttribute('href', '#home');
        return true;
      }

      resumeEl.hidden = false;
      const effectiveName = resumeFileName || fileNameFromUrl(rawMedia);

      if (isImgData) {
        resumeEl.dataset.image = rawMedia;
        if (effectiveName) resumeEl.dataset.filename = effectiveName;
        resumeEl.setAttribute('href', '#resume');
      } else if (isPdfData) {
        resumeEl.dataset.file = rawMedia;
        if (effectiveName) resumeEl.dataset.filename = effectiveName;
        resumeEl.setAttribute('href', '#resume');
      } else if (isDocData) {
        resumeEl.dataset.file = rawMedia;
        resumeEl.dataset.filename = effectiveName || 'Ankit_Tiwari_Resume.docx';
        resumeEl.setAttribute('href', '#resume');
        resumeEl.setAttribute('download', resumeEl.dataset.filename);
      } else {
        resumeEl.setAttribute('href', rawMedia);
        if (isImageMedia(rawMedia)) {
          resumeEl.dataset.image = rawMedia;
          if (effectiveName) resumeEl.dataset.filename = effectiveName;
        } else if (isPdfMedia(rawMedia)) {
          resumeEl.dataset.file = rawMedia;
          if (effectiveName) resumeEl.dataset.filename = effectiveName;
        } else if (isDocMedia(rawMedia)) {
          resumeEl.setAttribute('download', effectiveName || '');
        } else if (/^https?:/i.test(rawMedia)) {
          resumeEl.setAttribute('target', '_blank');
          resumeEl.setAttribute('rel', 'noreferrer');
        }
      }
      return true;
    };

    const applyHeroPhoto = () => {
      const doc = getPreviewDoc();
      const portrait = doc?.querySelector('.avatar-photo');
      const avatarCard = portrait?.closest('.avatar-card');
      if (!doc || !portrait || !avatarCard) return false;

      const imageUrl = heroImageField.get();
      const altText = heroAltInput.value.trim() || 'Portrait of Ankit Tiwari';
      if (imageUrl) {
        portrait.src = imageUrl;
        portrait.alt = altText;
        portrait.hidden = false;
        avatarCard.classList.add('has-photo');
      } else {
        portrait.removeAttribute('src');
        portrait.hidden = true;
        avatarCard.classList.remove('has-photo');
      }
      return true;
    };

    flushCallbacks.push(applyHeroCopy, applyHeroResume, applyHeroPhoto);

    syncCallbacks.push(doc => {
      const eyebrow = doc.querySelector('#home .hero-copy > .eyebrow');
      eyebrowInput.value = readTextWithoutChildren(eyebrow, '.status-dot');

      const titleEl = doc.querySelector('#hero-title');
      if (titleEl) {
        titleAccentInput.value = titleEl.querySelector('.gradient-text')?.textContent.trim() || '';
        titleMainInput.value = readTextWithoutChildren(titleEl, '.gradient-text, br');
      }

      introInput.value = doc.querySelector('#home .hero-intro')?.textContent.trim() || '';

      const ctaEl = doc.querySelector('.site-header .header-cta');
      ctaTextInput.value = readTextWithoutChildren(ctaEl, 'span');
      ctaUrlInput.value = ctaEl?.getAttribute('href') || '';

      const resumeEl = getResumeButton(doc);
      if (resumeEl) {
        resumeTextInput.value = readTextWithoutChildren(resumeEl, 'span');
        const storedImage = resumeEl.dataset.image || '';
        const storedFile = resumeEl.dataset.file || '';
        const storedHref = resumeEl.getAttribute('href') || '';
        const mediaVal = resumeEl.hidden
          ? ''
          : (storedImage || storedFile || (storedHref === '#resume' || storedHref === '#home' ? '' : storedHref));
        setResumeMedia(mediaVal, resumeEl.dataset.filename || fileNameFromUrl(mediaVal));
      }

      const portrait = doc.querySelector('.avatar-photo');
      if (portrait) {
        const isHidden = portrait.hidden || !portrait.closest('.avatar-card')?.classList.contains('has-photo');
        heroImageField.set(isHidden ? '' : portrait.getAttribute('src') || '');
        heroAltInput.value = portrait.getAttribute('alt') || 'Portrait of Ankit Tiwari';
      }

      syncSocials(doc);
    });

    heroCopyForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (applyHeroCopy()) await persistChanges('Hero details saved.');
    });

    heroResumeForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (applyHeroResume()) await persistChanges('Resume saved.');
    });

    socialForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const container = doc?.querySelector('#home .hero-social');
      if (!doc || !container) return;

      const label = socialLabelInput.value.trim();
      const url = socialUrlInput.value.trim();
      if (!label || !url || !isSafeMediaUrl(url, false)) {
        setSaveStatus('Please enter a valid label and URL.', 'error');
        return;
      }

      const links = [...container.querySelectorAll('a')];
      const idxText = socialEditIndex.value;
      const target = idxText !== '' ? links[Number(idxText)] : doc.createElement('a');
      if (!target) return;

      target.href = url;
      if (/^https?:/i.test(url)) {
        target.target = '_blank';
        target.rel = 'noreferrer';
      } else {
        target.removeAttribute('target');
        target.removeAttribute('rel');
      }
      const arrow = doc.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      target.replaceChildren(doc.createTextNode(`${label} `), arrow);

      if (idxText === '') {
        if (links.length > 0) {
          const divider = doc.createElement('span');
          divider.className = 'social-divider';
          container.append(divider);
        }
        container.append(target);
      }

      resetSocialForm();
      syncSocials(doc);
      await persistChanges('Social link saved.');
    });

    heroPhotoForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (applyHeroPhoto()) await persistChanges('Hero portrait saved.');
    });
  })();

  // 2. ABOUT MANAGER
  (() => {
    const leadForm = document.querySelector('#about-lead-form');
    const leadMainInput = document.querySelector('#about-lead-main');
    const leadAccentInput = document.querySelector('#about-lead-accent');

    const paraList = document.querySelector('#about-para-list');
    const paraCount = document.querySelector('#about-para-count');
    const paraForm = document.querySelector('#about-para-form');
    const paraEditIndex = document.querySelector('#about-para-edit-index');
    const paraInput = document.querySelector('#about-para-text');
    const paraSubmit = document.querySelector('#about-para-submit');
    const paraCancel = document.querySelector('#about-para-cancel');

    const factList = document.querySelector('#about-fact-list');
    const factCount = document.querySelector('#about-fact-count');
    const factForm = document.querySelector('#about-fact-form');
    const factEditIndex = document.querySelector('#about-fact-edit-index');
    const factNumInput = document.querySelector('#about-fact-num');
    const factLabelInput = document.querySelector('#about-fact-label');
    const factSubmit = document.querySelector('#about-fact-submit');
    const factCancel = document.querySelector('#about-fact-cancel');

    const resetParaForm = () => {
      paraEditIndex.value = '';
      paraForm.reset();
      paraSubmit.textContent = '+ Add paragraph';
      paraCancel.hidden = true;
    };
    const resetFactForm = () => {
      factEditIndex.value = '';
      factForm.reset();
      factSubmit.textContent = '+ Add highlight';
      factCancel.hidden = true;
    };
    resetCallbacks.push(resetParaForm, resetFactForm);
    paraCancel.addEventListener('click', resetParaForm);
    factCancel.addEventListener('click', resetFactForm);

    const syncAboutLists = doc => {
      paraList.innerHTML = '';
      const paras = [...doc.querySelectorAll('#about .about-detail > p')];
      paraCount.textContent = `${paras.length} total`;
      if (!paras.length) {
        paraList.innerHTML = '<p class="manager-empty">No paragraphs yet.</p>';
      } else {
        paras.forEach((p, idx) => {
          const text = p.textContent.trim();
          paraList.append(createManagerItem({
            title: `Paragraph ${idx + 1}`,
            subtitle: text,
            onEdit: () => {
              paraEditIndex.value = String(idx);
              paraInput.value = text;
              paraSubmit.textContent = 'Save paragraph';
              paraCancel.hidden = false;
              paraInput.focus();
            },
            onDelete: async () => {
              p.remove();
              if (paraEditIndex.value === String(idx)) resetParaForm();
              syncAboutLists(doc);
              await persistChanges('Paragraph removed.');
            }
          }));
        });
      }

      factList.innerHTML = '';
      const facts = [...doc.querySelectorAll('#about .about-facts > div')];
      factCount.textContent = `${facts.length} total`;
      if (!facts.length) {
        factList.innerHTML = '<p class="manager-empty">No highlights yet.</p>';
      } else {
        facts.forEach((div, idx) => {
          const num = div.querySelector('.fact-number')?.textContent.trim() || '';
          const caption = readTextWithoutChildren(div, '.fact-number');
          factList.append(createManagerItem({
            title: num || `Highlight ${idx + 1}`,
            subtitle: caption,
            onEdit: () => {
              factEditIndex.value = String(idx);
              factNumInput.value = num;
              factLabelInput.value = caption;
              factSubmit.textContent = 'Save highlight';
              factCancel.hidden = false;
              factNumInput.focus();
            },
            onDelete: async () => {
              div.remove();
              if (factEditIndex.value === String(idx)) resetFactForm();
              syncAboutLists(doc);
              await persistChanges('Highlight removed.');
            }
          }));
        });
      }
    };

    const applyAboutLead = () => {
      const doc = getPreviewDoc();
      const lead = doc?.querySelector('#about .about-lead');
      if (!doc || !lead) return false;
      if (!leadMainInput.value.trim() && !leadAccentInput.value.trim()) return true;
      const accent = doc.createElement('span');
      accent.className = 'gradient-text';
      accent.textContent = leadAccentInput.value.trim();
      lead.replaceChildren(doc.createTextNode(leadMainInput.value.trim()), doc.createElement('br'), accent);
      return true;
    };
    flushCallbacks.push(applyAboutLead);

    syncCallbacks.push(doc => {
      const lead = doc.querySelector('#about .about-lead');
      if (lead) {
        leadAccentInput.value = lead.querySelector('.gradient-text')?.textContent.trim() || '';
        leadMainInput.value = readTextWithoutChildren(lead, '.gradient-text, br');
      }
      syncAboutLists(doc);
    });

    leadForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (applyAboutLead()) await persistChanges('About heading saved.');
    });

    paraForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const detail = doc?.querySelector('#about .about-detail');
      if (!doc || !detail) return;

      const text = paraInput.value.trim();
      if (!text) return;

      const paras = [...detail.querySelectorAll(':scope > p')];
      const idxText = paraEditIndex.value;
      const target = idxText !== '' ? paras[Number(idxText)] : doc.createElement('p');
      if (!target) return;

      target.textContent = text;
      if (idxText === '') {
        const factsBox = detail.querySelector('.about-facts');
        if (factsBox) detail.insertBefore(target, factsBox);
        else detail.append(target);
      }

      resetParaForm();
      syncAboutLists(doc);
      await persistChanges('About paragraph saved.');
    });

    factForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const detail = doc?.querySelector('#about .about-detail');
      if (!doc || !detail) return;

      let factsBox = detail.querySelector('.about-facts');
      if (!factsBox) {
        factsBox = doc.createElement('div');
        factsBox.className = 'about-facts';
        detail.append(factsBox);
      }

      const num = factNumInput.value.trim();
      const caption = factLabelInput.value.trim();
      if (!num || !caption) return;

      const facts = [...factsBox.querySelectorAll(':scope > div')];
      const idxText = factEditIndex.value;
      const target = idxText !== '' ? facts[Number(idxText)] : doc.createElement('div');
      if (!target) return;

      const numSpan = doc.createElement('span');
      numSpan.className = 'fact-number';
      numSpan.textContent = num;
      const capSpan = doc.createElement('span');
      capSpan.textContent = caption;
      target.replaceChildren(numSpan, capSpan);
      if (idxText === '') factsBox.append(target);

      resetFactForm();
      syncAboutLists(doc);
      await persistChanges('About highlight saved.');
    });
  })();

  // 3. SKILLS MANAGER
  (() => {
    const catList = document.querySelector('#skill-cat-list');
    const catForm = document.querySelector('#skill-cat-form');
    const catEditIndex = document.querySelector('#skill-cat-edit-index');
    const catTitleInput = document.querySelector('#skill-cat-title');
    const chipDraftsBox = document.querySelector('#skill-chip-drafts');
    const itemNameInput = document.querySelector('#skill-item-name');
    const itemNoteInput = document.querySelector('#skill-item-note');
    const itemAddBtn = document.querySelector('#skill-item-add');
    const catSubmit = document.querySelector('#skill-cat-submit');
    const catCancel = document.querySelector('#skill-cat-cancel');

    let draftSkills = [];

    const renderDraftChips = () => {
      chipDraftsBox.innerHTML = '';
      if (!draftSkills.length) {
        chipDraftsBox.innerHTML = '<span style="color:#85869b;font-size:11px">Add skills below for this category.</span>';
        return;
      }
      draftSkills.forEach((item, idx) => {
        const chip = document.createElement('span');
        chip.className = 'draft-chip';
        chip.append(document.createTextNode(item.name));
        if (item.note) {
          const small = document.createElement('small');
          small.textContent = item.note;
          chip.append(document.createTextNode(' '), small);
        }
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.setAttribute('aria-label', `Remove ${item.name}`);
        rm.textContent = '×';
        rm.addEventListener('click', () => {
          draftSkills.splice(idx, 1);
          renderDraftChips();
        });
        chip.append(rm);
        chipDraftsBox.append(chip);
      });
    };

    const addDraftSkill = () => {
      const name = itemNameInput.value.trim();
      const note = itemNoteInput.value.trim();
      if (!name) return;
      draftSkills.push({ name, note });
      itemNameInput.value = '';
      itemNoteInput.value = '';
      renderDraftChips();
      itemNameInput.focus();
    };

    itemAddBtn.addEventListener('click', addDraftSkill);
    [itemNameInput, itemNoteInput].forEach(input => {
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addDraftSkill();
        }
      });
    });

    const resetSkillForm = () => {
      catEditIndex.value = '';
      catForm.reset();
      draftSkills = [];
      renderDraftChips();
      catSubmit.textContent = '+ Add skill category';
      catCancel.hidden = true;
    };
    resetCallbacks.push(resetSkillForm);
    catCancel.addEventListener('click', resetSkillForm);
    renderDraftChips();

    const parseSkillCard = card => {
      const title = card.querySelector('h3')?.textContent.trim() || '';
      const chips = [...card.querySelectorAll('.chip-list > span')].map(span => {
        const note = span.querySelector('small')?.textContent.trim() || '';
        const name = readTextWithoutChildren(span, 'small');
        return { name, note };
      });
      return { title, chips };
    };

    const renumberSkillCards = grid => {
      [...grid.querySelectorAll('.skill-card')].forEach((card, idx) => {
        const idxEl = card.querySelector('.skill-index');
        if (idxEl) idxEl.textContent = String(idx + 1).padStart(2, '0');
      });
    };

    const syncSkills = doc => {
      catList.innerHTML = '';
      const grid = doc.querySelector('#skills .skill-groups');
      const cards = grid ? [...grid.querySelectorAll('.skill-card')] : [];
      if (!cards.length) {
        catList.innerHTML = '<p class="manager-empty">No skill categories yet.</p>';
        return;
      }
      cards.forEach((card, idx) => {
        const data = parseSkillCard(card);
        const summary = data.chips.map(c => (c.note ? `${c.name} (${c.note})` : c.name)).join(', ');
        catList.append(createManagerItem({
          title: data.title || `Category ${idx + 1}`,
          subtitle: summary || 'No skills added',
          onEdit: () => {
            catEditIndex.value = String(idx);
            catTitleInput.value = data.title;
            draftSkills = data.chips.map(c => ({ ...c }));
            renderDraftChips();
            catSubmit.textContent = 'Save category';
            catCancel.hidden = false;
            catTitleInput.focus();
          },
          onDelete: async () => {
            card.remove();
            if (grid) renumberSkillCards(grid);
            if (catEditIndex.value === String(idx)) resetSkillForm();
            syncSkills(doc);
            await persistChanges('Skill category removed.');
          }
        }));
      });
    };

    syncCallbacks.push(syncSkills);

    catForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const grid = doc?.querySelector('#skills .skill-groups');
      if (!doc || !grid) return;

      if (itemNameInput.value.trim()) addDraftSkill();
      const title = catTitleInput.value.trim();
      if (!title) return;

      const idxText = catEditIndex.value;
      const cards = [...grid.querySelectorAll('.skill-card')];
      const target = idxText !== '' ? cards[Number(idxText)] : doc.createElement('article');
      if (!target) return;
      target.className = 'skill-card';

      const idxSpan = doc.createElement('span');
      idxSpan.className = 'skill-index';
      idxSpan.textContent = String((idxText !== '' ? Number(idxText) : cards.length) + 1).padStart(2, '0');

      const h3 = doc.createElement('h3');
      h3.textContent = title;

      const chipList = doc.createElement('div');
      chipList.className = 'chip-list';
      draftSkills.forEach(item => {
        const chip = doc.createElement('span');
        chip.textContent = item.name;
        if (item.note) {
          const small = doc.createElement('small');
          small.textContent = item.note;
          chip.append(doc.createTextNode(' '), small);
        }
        chipList.append(chip);
      });

      target.replaceChildren(idxSpan, h3, chipList);
      if (idxText === '') grid.append(target);

      renumberSkillCards(grid);
      resetSkillForm();
      syncSkills(doc);
      await persistChanges('Skill category saved.');
    });
  })();

  // 4. PROJECTS MANAGER
  (() => {
    const projList = document.querySelector('#project-list');
    const projForm = document.querySelector('#project-form');
    const projEditIndex = document.querySelector('#proj-edit-index');
    const projTitleInput = document.querySelector('#proj-title');
    const projMetaInput = document.querySelector('#proj-meta');
    const projDescInput = document.querySelector('#proj-desc');
    const projLiveInput = document.querySelector('#proj-live');
    const projGithubInput = document.querySelector('#proj-github');
    const projSubmit = document.querySelector('#proj-submit');
    const projCancel = document.querySelector('#proj-cancel');
    const projImageField = createImageField({
      fileInput: document.querySelector('#proj-image-file'),
      urlInput: document.querySelector('#proj-image-url'),
      clearBtn: document.querySelector('#proj-image-clear'),
      previewBox: document.querySelector('#proj-image-preview')
    });

    const resetProjectForm = () => {
      projEditIndex.value = '';
      projForm.reset();
      projImageField.set('');
      projSubmit.textContent = '+ Add project';
      projCancel.hidden = true;
    };
    resetCallbacks.push(resetProjectForm);
    projCancel.addEventListener('click', resetProjectForm);

    const renumberProjects = grid => {
      const cards = [...grid.querySelectorAll('.project-card')];
      const total = String(cards.length).padStart(2, '0');
      cards.forEach((card, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const indexSpan = card.querySelector('.project-meta span:last-child');
        if (indexSpan) indexSpan.textContent = `${num} / ${total}`;
        const mediaLabel = card.querySelector('.project-media .art-label, .custom-art .art-label');
        if (mediaLabel) {
          const tagText = card.querySelector('.project-meta span:first-child')?.textContent.split('·')[0].trim() || 'PROJECT';
          mediaLabel.textContent = `${num} — ${tagText.toUpperCase()}`;
        }
      });
    };

    const readProjectCard = card => ({
      title: card.querySelector('h3')?.textContent.trim() || '',
      meta: card.querySelector('.project-meta span:first-child')?.textContent.trim() || '',
      description: card.querySelector(':scope > p')?.textContent.trim() || '',
      liveUrl: card.querySelector('.project-preview')?.getAttribute('href') || '',
      githubUrl: card.querySelector('.project-link')?.getAttribute('href') || '',
      imageUrl: card.querySelector('.project-thumb')?.getAttribute('src') || ''
    });

    const syncProjectsList = doc => {
      projList.innerHTML = '';
      const grid = doc.querySelector('.project-grid');
      const cards = grid ? [...grid.querySelectorAll('.project-card')] : [];
      if (!cards.length) {
        projList.innerHTML = '<p class="manager-empty">No projects yet.</p>';
        return;
      }
      cards.forEach((card, idx) => {
        const data = readProjectCard(card);
        projList.append(createManagerItem({
          title: data.title || `Project ${idx + 1}`,
          subtitle: data.meta || 'PROJECT',
          thumbUrl: data.imageUrl,
          onEdit: () => {
            projEditIndex.value = String(idx);
            projTitleInput.value = data.title;
            projMetaInput.value = data.meta;
            projDescInput.value = data.description;
            projLiveInput.value = data.liveUrl;
            projGithubInput.value = data.githubUrl;
            projImageField.set(data.imageUrl);
            projSubmit.textContent = 'Save project';
            projCancel.hidden = false;
            projTitleInput.focus();
          },
          onDelete: async () => {
            card.remove();
            if (grid) renumberProjects(grid);
            if (projEditIndex.value === String(idx)) resetProjectForm();
            syncProjectsList(doc);
            await persistChanges('Project removed.');
          }
        }));
      });
    };

    syncCallbacks.push(syncProjectsList);

    const buildProjectArt = (doc, { title, meta, imageUrl, existingArt, numLabel }) => {
      const shortTag = (meta.split('·')[0] || 'PROJECT').trim().toUpperCase();
      if (imageUrl) {
        const wrap = doc.createElement('div');
        wrap.className = 'project-art project-media';
        const img = doc.createElement('img');
        img.className = 'project-thumb';
        img.src = imageUrl;
        img.alt = `${title} preview`;
        const label = doc.createElement('div');
        label.className = 'art-label';
        label.textContent = `${numLabel} — ${shortTag}`;
        wrap.append(img, label);
        return wrap;
      }

      if (existingArt && !existingArt.classList.contains('project-media') && !existingArt.classList.contains('custom-art')) {
        return existingArt;
      }

      const art = doc.createElement('div');
      art.className = 'project-art custom-art';
      art.setAttribute('aria-hidden', 'true');
      const dots = doc.createElement('div');
      dots.className = 'window-dots';
      dots.append(doc.createElement('i'), doc.createElement('i'), doc.createElement('i'));

      const body = doc.createElement('div');
      body.className = 'custom-art-body';
      const tagEl = doc.createElement('span');
      tagEl.className = 'custom-art-tag';
      tagEl.textContent = meta.toUpperCase();
      const titleEl = doc.createElement('strong');
      titleEl.className = 'custom-art-title';
      titleEl.textContent = title;
      body.append(tagEl, titleEl);

      const label = doc.createElement('div');
      label.className = 'art-label';
      label.textContent = `${numLabel} — ${shortTag}`;

      art.append(dots, body, label);
      return art;
    };

    const createProjectLink = (doc, className, href, text) => {
      const link = doc.createElement('a');
      link.className = className;
      link.href = href;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.textContent = `${text} `;
      const arrow = doc.createElement('span');
      arrow.textContent = '↗';
      link.append(arrow);
      return link;
    };

    projForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const grid = doc?.querySelector('.project-grid');
      if (!doc || !grid) return;

      const title = projTitleInput.value.trim();
      const meta = projMetaInput.value.trim().toUpperCase();
      const description = projDescInput.value.trim();
      const liveUrl = projLiveInput.value.trim();
      const githubUrl = projGithubInput.value.trim();
      const imageUrl = projImageField.get();

      if (!title || !meta || !description) return;
      if (!isSafeMediaUrl(liveUrl, false) || !isSafeMediaUrl(githubUrl, false)) {
        setSaveStatus('Please enter valid HTTP/HTTPS project links.', 'error');
        return;
      }

      const idxText = projEditIndex.value;
      const cards = [...grid.querySelectorAll('.project-card')];
      const existingCard = idxText !== '' ? cards[Number(idxText)] : null;
      const card = existingCard || doc.createElement('article');
      card.className = 'project-card';

      const existingArt = existingCard?.querySelector('.project-art') || null;
      const numLabel = String((existingCard ? Number(idxText) : cards.length) + 1).padStart(2, '0');
      const artEl = buildProjectArt(doc, { title, meta, imageUrl, existingArt, numLabel });

      const metaDiv = doc.createElement('div');
      metaDiv.className = 'project-meta';
      const metaSpan = doc.createElement('span');
      metaSpan.textContent = meta;
      const countSpan = doc.createElement('span');
      metaDiv.append(metaSpan, countSpan);

      const h3 = doc.createElement('h3');
      h3.textContent = title;
      const descP = doc.createElement('p');
      descP.textContent = description;

      const actions = doc.createElement('div');
      actions.className = 'project-actions';
      if (liveUrl) actions.append(createProjectLink(doc, 'project-preview', liveUrl, 'Live preview'));
      if (githubUrl) actions.append(createProjectLink(doc, 'project-link', githubUrl, 'Explore on GitHub'));

      card.replaceChildren(artEl, metaDiv, h3, descP);
      if (actions.children.length) card.append(actions);
      if (!existingCard) grid.append(card);

      renumberProjects(grid);
      resetProjectForm();
      syncProjectsList(doc);
      await persistChanges('Project saved.');
    });
  })();

  // 5. EDUCATION & SEMESTERS MANAGER
  (() => {
    const semList = document.querySelector('#semester-list');
    const semCount = document.querySelector('#sem-count');
    const semForm = document.querySelector('#semester-form');
    const semEditIndex = document.querySelector('#sem-edit-index');
    const semLabelInput = document.querySelector('#sem-label');
    const semCgpaInput = document.querySelector('#sem-cgpa');
    const semSubmit = document.querySelector('#sem-submit');
    const semCancel = document.querySelector('#sem-cancel');

    const eduList = document.querySelector('#edu-list');
    const eduCount = document.querySelector('#edu-count');
    const eduForm = document.querySelector('#edu-form');
    const eduEditIndex = document.querySelector('#edu-edit-index');
    const eduDateInput = document.querySelector('#edu-date');
    const eduTagInput = document.querySelector('#edu-tag');
    const eduSchoolInput = document.querySelector('#edu-school');
    const eduLocationInput = document.querySelector('#edu-location');
    const eduResultInput = document.querySelector('#edu-result');
    const eduSubmit = document.querySelector('#edu-submit');
    const eduCancel = document.querySelector('#edu-cancel');

    const formatCgpaScore = raw => {
      const clean = raw.trim();
      return /^\d+(\.\d+)?$/.test(clean) ? `${clean} CGPA` : clean;
    };

    const resetSemesterForm = () => {
      semEditIndex.value = '';
      semForm.reset();
      semSubmit.textContent = '+ Add semester';
      semCancel.hidden = true;
      const count = getPreviewDoc()?.querySelectorAll('.semester-row > span').length || 0;
      semLabelInput.placeholder = `e.g. Semester ${count + 1}`;
    };

    const resetEduForm = () => {
      eduEditIndex.value = '';
      eduForm.reset();
      eduSubmit.textContent = '+ Add education';
      eduCancel.hidden = true;
    };

    resetCallbacks.push(resetSemesterForm, resetEduForm);
    semCancel.addEventListener('click', resetSemesterForm);
    eduCancel.addEventListener('click', resetEduForm);

    const syncEducation = doc => {
      semList.innerHTML = '';
      const spans = [...doc.querySelectorAll('.semester-row > span')];
      semCount.textContent = `${spans.length} total`;
      if (!semEditIndex.value) semLabelInput.placeholder = `e.g. Semester ${spans.length + 1}`;
      if (!spans.length) {
        semList.innerHTML = '<p class="manager-empty">No semesters added yet.</p>';
      } else {
        spans.forEach((span, idx) => {
          const bold = span.querySelector('b');
          const score = bold ? bold.textContent.trim() : '';
          const label = readTextWithoutChildren(span, 'b');
          semList.append(createManagerItem({
            title: label || `Semester ${idx + 1}`,
            subtitle: score || 'No score',
            onEdit: () => {
              semEditIndex.value = String(idx);
              semLabelInput.value = label;
              semCgpaInput.value = score;
              semSubmit.textContent = 'Save semester';
              semCancel.hidden = false;
              semLabelInput.focus();
            },
            onDelete: async () => {
              span.remove();
              if (semEditIndex.value === String(idx)) resetSemesterForm();
              syncEducation(doc);
              await persistChanges('Semester removed.');
            }
          }));
        });
      }

      eduList.innerHTML = '';
      const items = [...doc.querySelectorAll('#education .timeline > .timeline-item')];
      eduCount.textContent = `${items.length} total`;
      if (!items.length) {
        eduList.innerHTML = '<p class="manager-empty">No education entries yet.</p>';
      } else {
        items.forEach((item, idx) => {
          const date = item.querySelector('.timeline-date')?.textContent.trim() || '';
          const tag = item.querySelector('.timeline-tag')?.textContent.trim() || '';
          const school = item.querySelector('.timeline-content h3')?.textContent.trim() || '';
          const location = item.querySelector('.school-location')?.textContent.trim() || '';
          const result = item.querySelector('.result-pill')?.textContent.trim() || '';
          eduList.append(createManagerItem({
            title: school || `Entry ${idx + 1}`,
            subtitle: `${date}${location ? ` · ${location}` : ''}`,
            onEdit: () => {
              eduEditIndex.value = String(idx);
              eduDateInput.value = date;
              eduTagInput.value = tag;
              eduSchoolInput.value = school;
              eduLocationInput.value = location;
              eduResultInput.value = result;
              eduSubmit.textContent = 'Save education';
              eduCancel.hidden = false;
              eduSchoolInput.focus();
            },
            onDelete: async () => {
              item.remove();
              if (eduEditIndex.value === String(idx)) resetEduForm();
              syncEducation(doc);
              await persistChanges('Education entry removed.');
            }
          }));
        });
      }
    };

    syncCallbacks.push(syncEducation);

    semForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      if (!doc) return;

      let row = doc.querySelector('.semester-row');
      if (!row) {
        const firstContent = doc.querySelector('#education .timeline-content');
        if (!firstContent) return;
        row = doc.createElement('div');
        row.className = 'semester-row';
        firstContent.append(row);
      }

      const label = semLabelInput.value.trim();
      const score = formatCgpaScore(semCgpaInput.value);
      if (!label || !score) return;

      const idxText = semEditIndex.value;
      const spans = [...row.querySelectorAll(':scope > span')];
      const targetSpan = idxText !== '' ? spans[Number(idxText)] : doc.createElement('span');
      if (!targetSpan) return;

      targetSpan.textContent = `${label} `;
      const bold = doc.createElement('b');
      bold.textContent = score;
      targetSpan.append(bold);
      if (idxText === '') row.append(targetSpan);

      resetSemesterForm();
      syncEducation(doc);
      await persistChanges('Semester CGPA saved.');
    });

    eduForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const timeline = doc?.querySelector('#education .timeline');
      if (!doc || !timeline) return;

      const date = eduDateInput.value.trim();
      const tag = eduTagInput.value.trim().toUpperCase();
      const school = eduSchoolInput.value.trim();
      const location = eduLocationInput.value.trim();
      const result = eduResultInput.value.trim();
      if (!date || !school || !location) return;

      const items = [...timeline.querySelectorAll(':scope > .timeline-item')];
      const idxText = eduEditIndex.value;
      const existing = idxText !== '' ? items[Number(idxText)] : null;
      const existingSemesters = existing?.querySelector('.semester-row') || null;
      const item = existing || doc.createElement('article');
      item.className = 'timeline-item';

      const dateDiv = doc.createElement('div');
      dateDiv.className = 'timeline-date';
      dateDiv.textContent = date;

      const markerDiv = doc.createElement('div');
      markerDiv.className = 'timeline-marker';

      const contentDiv = doc.createElement('div');
      contentDiv.className = 'timeline-content';

      if (tag) {
        const tagSpan = doc.createElement('span');
        tagSpan.className = 'timeline-tag';
        tagSpan.textContent = tag;
        contentDiv.append(tagSpan);
      }

      const h3 = doc.createElement('h3');
      h3.textContent = school;
      const locP = doc.createElement('p');
      locP.className = 'school-location';
      locP.textContent = location;
      contentDiv.append(h3, locP);

      if (existingSemesters) contentDiv.append(existingSemesters);
      if (result) {
        const pill = doc.createElement('div');
        pill.className = 'result-pill';
        pill.textContent = result;
        contentDiv.append(pill);
      }

      item.replaceChildren(dateDiv, markerDiv, contentDiv);
      if (!existing) timeline.append(item);

      resetEduForm();
      syncEducation(doc);
      await persistChanges('Education entry saved.');
    });
  })();

  // 6. CERTIFICATES MANAGER
  (() => {
    const certList = document.querySelector('#cert-list');
    const certForm = document.querySelector('#cert-form');
    const certEditIndex = document.querySelector('#cert-edit-index');
    const certTitleInput = document.querySelector('#cert-title');
    const certTypeInput = document.querySelector('#cert-type');
    const certSubInput = document.querySelector('#cert-sub');
    const certDetailInput = document.querySelector('#cert-detail');
    const certVerifyInput = document.querySelector('#cert-verify');
    const certSubmit = document.querySelector('#cert-submit');
    const certCancel = document.querySelector('#cert-cancel');
    const certFileInput = document.querySelector('#cert-image-file');
    const certUrlInput = document.querySelector('#cert-image-url');
    const certClearBtn = document.querySelector('#cert-image-clear');
    const certImgBox = document.querySelector('#cert-image-preview');
    const certImgEl = certImgBox.querySelector('img');
    const certPdfBox = document.querySelector('#cert-pdf-preview');
    const certPdfName = document.querySelector('#cert-pdf-name');
    let certFileName = '';

    const syncCertMediaPreview = (value, fileName = '') => {
      const clean = (value || '').trim();
      certFileName = fileName || certFileName;
      if (clean && isPdfMedia(clean) && isSafeMediaUrl(clean, false, true)) {
        certImgEl.removeAttribute('src');
        certImgBox.hidden = true;
        certPdfName.textContent = `PDF attached: ${certFileName || 'certificate.pdf'}`;
        certPdfBox.hidden = false;
        certClearBtn.hidden = false;
      } else if (clean && isSafeMediaUrl(clean, true, false)) {
        certImgEl.src = clean;
        certImgBox.hidden = false;
        certPdfBox.hidden = true;
        certClearBtn.hidden = false;
      } else {
        certImgEl.removeAttribute('src');
        certImgBox.hidden = true;
        certPdfBox.hidden = true;
        certClearBtn.hidden = !clean;
      }
    };

    const setCertMedia = (value, fileName = '') => {
      certFileName = fileName;
      certUrlInput.value = value || '';
      syncCertMediaPreview(value || '', fileName);
    };

    certFileInput.addEventListener('change', async () => {
      const file = certFileInput.files?.[0];
      certFileInput.value = '';
      if (!file) return;
      try {
        setSaveStatus('Processing certificate file…');
        const uploaded = await readCertificateFile(file);
        setCertMedia(uploaded.url, uploaded.fileName);
        setSaveStatus(uploaded.kind === 'pdf' ? 'PDF ready — click button to save.' : 'Image ready — click button to save.');
      } catch (err) {
        setSaveStatus(err.message || 'Could not load certificate file.', 'error');
      }
    });

    certUrlInput.addEventListener('input', () => {
      certFileName = '';
      syncCertMediaPreview(certUrlInput.value);
    });
    certClearBtn.addEventListener('click', () => setCertMedia('', ''));

    const resetCertForm = () => {
      certEditIndex.value = '';
      certForm.reset();
      setCertMedia('', '');
      certSubmit.textContent = '+ Add certificate';
      certCancel.hidden = true;
    };
    resetCallbacks.push(resetCertForm);
    certCancel.addEventListener('click', resetCertForm);

    const readCertificateCard = card => ({
      title: card.querySelector('strong')?.textContent.trim() || card.dataset.certificate || '',
      type: card.querySelector('.cert-type')?.textContent.trim() || 'CERTIFICATION',
      subtitle: card.querySelector('.cert-sub')?.textContent.trim() || '',
      detail: card.dataset.detail || '',
      verifyUrl: card.dataset.verify || '',
      imageUrl: card.dataset.image || card.querySelector('.cert-thumb')?.getAttribute('src') || '',
      fileUrl: card.dataset.file || '',
      fileName: card.dataset.filename || '',
      icon: card.querySelector('.cert-icon')?.textContent.trim() || ''
    });

    const renderCertificateCard = (doc, card, { title, type, subtitle, detail, verifyUrl, mediaUrl, fileName, iconChar }) => {
      card.dataset.certificate = title;
      card.dataset.detail = detail;
      const pdf = Boolean(mediaUrl && isPdfMedia(mediaUrl));

      if (pdf) {
        card.dataset.file = mediaUrl;
        if (fileName) card.dataset.filename = fileName;
        else delete card.dataset.filename;
        delete card.dataset.image;
      } else if (mediaUrl) {
        card.dataset.image = mediaUrl;
        delete card.dataset.file;
        delete card.dataset.filename;
      } else {
        delete card.dataset.image;
        delete card.dataset.file;
        delete card.dataset.filename;
      }

      if (verifyUrl) card.dataset.verify = verifyUrl;
      else delete card.dataset.verify;

      const nodes = [];
      if (pdf) {
        const badge = doc.createElement('span');
        badge.className = 'cert-pdf-badge';
        badge.textContent = 'PDF CERTIFICATE';
        nodes.push(badge);
      } else if (mediaUrl) {
        const thumbWrap = doc.createElement('div');
        thumbWrap.className = 'cert-thumb-wrap';
        const img = doc.createElement('img');
        img.className = 'cert-thumb';
        img.src = mediaUrl;
        img.alt = `${title} certificate`;
        thumbWrap.append(img);
        nodes.push(thumbWrap);
      } else {
        const iconSpan = doc.createElement('span');
        iconSpan.className = 'cert-icon';
        iconSpan.textContent = iconChar;
        nodes.push(iconSpan);
      }

      const typeSpan = doc.createElement('span');
      typeSpan.className = 'cert-type';
      typeSpan.textContent = type;

      const titleStrong = doc.createElement('strong');
      titleStrong.textContent = title;

      const subSpan = doc.createElement('span');
      subSpan.className = 'cert-sub';
      subSpan.textContent = subtitle;

      const openSpan = doc.createElement('span');
      openSpan.className = 'cert-open';
      openSpan.textContent = mediaUrl ? 'View certificate ↗' : 'View details ↗';

      nodes.push(typeSpan, titleStrong, subSpan, openSpan);
      card.replaceChildren(...nodes);
    };

    const syncCertificatesList = doc => {
      certList.innerHTML = '';
      const cards = [...doc.querySelectorAll('.certificate-grid > .certificate-card')];
      if (!cards.length) {
        certList.innerHTML = '<p class="manager-empty">No certificates yet.</p>';
        return;
      }
      cards.forEach((card, idx) => {
        const data = readCertificateCard(card);
        const statusLabel = data.fileUrl
          ? `${data.type} · PDF attached`
          : data.imageUrl
            ? `${data.type} · Image attached`
            : data.type;
        certList.append(createManagerItem({
          title: data.title || `Certificate ${idx + 1}`,
          subtitle: statusLabel,
          thumbUrl: data.imageUrl,
          onUpload: async file => {
            try {
              setSaveStatus('Uploading certificate…');
              const uploaded = await readCertificateFile(file);
              renderCertificateCard(doc, card, {
                title: data.title,
                type: data.type,
                subtitle: data.subtitle,
                detail: data.detail || `${data.type} · ${data.subtitle}`,
                verifyUrl: data.verifyUrl,
                mediaUrl: uploaded.url,
                fileName: uploaded.fileName,
                iconChar: data.icon || CERT_ICONS[idx % CERT_ICONS.length]
              });
              syncCertificatesList(doc);
              await persistChanges(`Uploaded certificate for ${data.title}.`);
            } catch (err) {
              setSaveStatus(err.message || 'Could not upload certificate.', 'error');
            }
          },
          onEdit: () => {
            certEditIndex.value = String(idx);
            certTitleInput.value = data.title;
            certTypeInput.value = data.type;
            certSubInput.value = data.subtitle;
            certDetailInput.value = data.detail;
            certVerifyInput.value = data.verifyUrl;
            setCertMedia(data.fileUrl || data.imageUrl, data.fileName);
            certSubmit.textContent = 'Save certificate';
            certCancel.hidden = false;
            certTitleInput.focus();
          },
          onDelete: async () => {
            card.remove();
            if (certEditIndex.value === String(idx)) resetCertForm();
            syncCertificatesList(doc);
            await persistChanges('Certificate removed.');
          }
        }));
      });
    };

    syncCallbacks.push(syncCertificatesList);

    certForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const grid = doc?.querySelector('.certificate-grid');
      if (!doc || !grid) return;

      const title = certTitleInput.value.trim();
      const type = certTypeInput.value.trim().toUpperCase();
      const subtitle = certSubInput.value.trim();
      const detail = certDetailInput.value.trim() || `${type.charAt(0)}${type.slice(1).toLowerCase()} · ${subtitle}`;
      const verifyUrl = certVerifyInput.value.trim();
      const rawMedia = certUrlInput.value.trim();
      const mediaUrl = isSafeMediaUrl(rawMedia, true, true) ? rawMedia : '';

      if (!title || !type || !subtitle) return;
      if (!isSafeMediaUrl(verifyUrl, false)) {
        setSaveStatus('Please enter a valid HTTP/HTTPS verification URL.', 'error');
        return;
      }
      if (rawMedia && !mediaUrl) {
        setSaveStatus('Please enter a valid certificate image or PDF URL.', 'error');
        return;
      }

      const idxText = certEditIndex.value;
      const cards = [...grid.querySelectorAll('.certificate-card')];
      const existingCard = idxText !== '' ? cards[Number(idxText)] : null;
      const card = existingCard || doc.createElement('button');
      card.className = 'certificate-card';
      card.type = 'button';

      const cardIndex = existingCard ? Number(idxText) : cards.length;
      const prevData = existingCard ? readCertificateCard(existingCard) : null;
      const iconChar = prevData?.icon || CERT_ICONS[cardIndex % CERT_ICONS.length];

      renderCertificateCard(doc, card, {
        title,
        type,
        subtitle,
        detail,
        verifyUrl,
        mediaUrl,
        fileName: certFileName || prevData?.fileName || '',
        iconChar
      });
      if (!existingCard) grid.append(card);

      resetCertForm();
      syncCertificatesList(doc);
      await persistChanges('Certificate saved.');
    });
  })();

  // 7. CONTACT & FOOTER MANAGER
  (() => {
    const copyForm = document.querySelector('#contact-copy-form');
    const titleMainInput = document.querySelector('#contact-title-main');
    const titleAccentInput = document.querySelector('#contact-title-accent');
    const descInput = document.querySelector('#contact-desc');
    const ctaTextInput = document.querySelector('#contact-cta-text');
    const ctaUrlInput = document.querySelector('#contact-cta-url');
    const footerNoteInput = document.querySelector('#footer-note');

    const linkList = document.querySelector('#contact-link-list');
    const linkCount = document.querySelector('#contact-link-count');
    const linkForm = document.querySelector('#contact-link-form');
    const linkEditIndex = document.querySelector('#contact-link-edit-index');
    const linkLabelInput = document.querySelector('#contact-link-label');
    const linkValueInput = document.querySelector('#contact-link-value');
    const linkUrlInput = document.querySelector('#contact-link-url');
    const linkSubmit = document.querySelector('#contact-link-submit');
    const linkCancel = document.querySelector('#contact-link-cancel');

    const resetLinkForm = () => {
      linkEditIndex.value = '';
      linkForm.reset();
      linkSubmit.textContent = '+ Add contact channel';
      linkCancel.hidden = true;
    };
    resetCallbacks.push(resetLinkForm);
    linkCancel.addEventListener('click', resetLinkForm);

    const syncContactLinks = doc => {
      linkList.innerHTML = '';
      const links = [...doc.querySelectorAll('#contact .contact-links > a')];
      linkCount.textContent = `${links.length} total`;
      if (!links.length) {
        linkList.innerHTML = '<p class="manager-empty">No contact channels yet.</p>';
        return;
      }
      links.forEach((link, idx) => {
        const label = link.querySelector('.contact-label')?.textContent.trim() || '';
        const value = link.querySelector('span:not(.contact-label)')?.textContent.trim() || '';
        const href = link.getAttribute('href') || '';
        linkList.append(createManagerItem({
          title: label || `Channel ${idx + 1}`,
          subtitle: value || href,
          onEdit: () => {
            linkEditIndex.value = String(idx);
            linkLabelInput.value = label;
            linkValueInput.value = value;
            linkUrlInput.value = href;
            linkSubmit.textContent = 'Save channel';
            linkCancel.hidden = false;
            linkLabelInput.focus();
          },
          onDelete: async () => {
            link.remove();
            if (linkEditIndex.value === String(idx)) resetLinkForm();
            syncContactLinks(doc);
            await persistChanges('Contact channel removed.');
          }
        }));
      });
    };

    const applyContactCopy = () => {
      const doc = getPreviewDoc();
      if (!doc) return false;
      const ctaUrl = ctaUrlInput.value.trim();
      if (!isSafeMediaUrl(ctaUrl, false)) {
        setSaveStatus('Please enter a valid contact CTA link.', 'error');
        return false;
      }

      const h2 = doc.querySelector('#contact .contact-copy h2');
      if (h2 && (titleMainInput.value.trim() || titleAccentInput.value.trim())) {
        const accent = doc.createElement('span');
        accent.className = 'gradient-text';
        accent.textContent = titleAccentInput.value.trim();
        h2.replaceChildren(doc.createTextNode(titleMainInput.value.trim()), doc.createElement('br'), accent);
      }

      const descP = doc.querySelector('#contact .contact-copy > p:not(.eyebrow)');
      if (descP && descInput.value.trim()) descP.textContent = descInput.value.trim();

      const cta = doc.querySelector('#contact .contact-copy > .button-primary');
      if (cta && ctaTextInput.value.trim()) {
        const arrow = doc.createElement('span');
        arrow.textContent = '↗';
        cta.replaceChildren(doc.createTextNode(`${ctaTextInput.value.trim()} `), arrow);
        if (ctaUrl) cta.setAttribute('href', ctaUrl);
      }

      const footerP = doc.querySelector('footer.site-footer > p');
      if (footerP && footerNoteInput.value.trim()) footerP.textContent = footerNoteInput.value.trim();
      return true;
    };
    flushCallbacks.push(applyContactCopy);

    syncCallbacks.push(doc => {
      const h2 = doc.querySelector('#contact .contact-copy h2');
      if (h2) {
        titleAccentInput.value = h2.querySelector('.gradient-text')?.textContent.trim() || '';
        titleMainInput.value = readTextWithoutChildren(h2, '.gradient-text, br');
      }
      descInput.value = doc.querySelector('#contact .contact-copy > p:not(.eyebrow)')?.textContent.trim() || '';
      const cta = doc.querySelector('#contact .contact-copy > .button-primary');
      ctaTextInput.value = readTextWithoutChildren(cta, 'span');
      ctaUrlInput.value = cta?.getAttribute('href') || '';
      footerNoteInput.value = doc.querySelector('footer.site-footer > p')?.textContent.trim() || '';
      syncContactLinks(doc);
    });

    copyForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (applyContactCopy()) await persistChanges('Contact & footer saved.');
    });

    linkForm.addEventListener('submit', async event => {
      event.preventDefault();
      const doc = getPreviewDoc();
      const list = doc?.querySelector('#contact .contact-links');
      if (!doc || !list) return;

      const label = linkLabelInput.value.trim().toUpperCase();
      const value = linkValueInput.value.trim();
      const url = linkUrlInput.value.trim();
      if (!label || !value || !url || !isSafeMediaUrl(url, false)) {
        setSaveStatus('Please enter a valid channel label, text, and destination.', 'error');
        return;
      }

      const links = [...list.querySelectorAll(':scope > a')];
      const idxText = linkEditIndex.value;
      const target = idxText !== '' ? links[Number(idxText)] : doc.createElement('a');
      if (!target) return;

      target.href = url;
      if (/^https?:/i.test(url)) {
        target.target = '_blank';
        target.rel = 'noreferrer';
      } else {
        target.removeAttribute('target');
        target.removeAttribute('rel');
      }

      const labelSpan = doc.createElement('span');
      labelSpan.className = 'contact-label';
      labelSpan.textContent = label;
      const valueSpan = doc.createElement('span');
      valueSpan.textContent = value;
      const arrow = doc.createElement('b');
      arrow.textContent = '↗';

      target.replaceChildren(labelSpan, valueSpan, arrow);
      if (idxText === '') list.append(target);

      resetLinkForm();
      syncContactLinks(doc);
      await persistChanges('Contact channel saved.');
    });
  })();

  function syncAllManagers(doc) {
    if (!doc) return;
    syncCallbacks.forEach(fn => fn(doc));
  }

  function readStorageJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function syncSpringBootSkillOnce(doc) {
    if (localStorage.getItem(SPRING_BOOT_MIGRATION_KEY)) return false;
    localStorage.setItem(SPRING_BOOT_MIGRATION_KEY, '1');
    const skillsEl = doc.querySelector('#skills');
    if (!skillsEl || /spring\s*boot/i.test(skillsEl.textContent || '')) return false;
    const cards = [...skillsEl.querySelectorAll('.skill-card')];
    const webCard = cards.find(card => /web/i.test(card.querySelector('h3')?.textContent || '')) || cards[1] || cards[0];
    const chipList = webCard?.querySelector('.chip-list');
    if (!chipList) return false;
    const chip = doc.createElement('span');
    chip.textContent = 'Spring Boot';
    chipList.append(chip);
    return true;
  }

  function syncDefaultCertificationsOnce(doc) {
    if (localStorage.getItem(CERTS_MIGRATION_KEY)) return false;
    localStorage.setItem(CERTS_MIGRATION_KEY, '1');
    const grid = doc.querySelector('#certificates .certificate-grid');
    if (!grid) return false;
    const existingText = grid.textContent || '';
    const additions = [
      {
        match: /sap\s*abap/i,
        icon: '◈',
        type: 'CERTIFICATION',
        title: 'SAP ABAP',
        sub: 'SAP ABAP Certification',
        cert: 'SAP ABAP Certification',
        detail: 'Certification · SAP ABAP'
      },
      {
        match: /salesforce\s*pd1/i,
        icon: '✳',
        type: 'CERTIFICATION',
        title: 'Salesforce PD1',
        sub: 'Platform Developer I',
        cert: 'Salesforce PD1 Certification',
        detail: 'Certification · Salesforce Platform Developer I'
      }
    ];
    let changed = false;
    additions.forEach(item => {
      if (item.match.test(existingText)) return;
      const btn = doc.createElement('button');
      btn.className = 'certificate-card';
      btn.type = 'button';
      btn.dataset.certificate = item.cert;
      btn.dataset.detail = item.detail;

      const icon = doc.createElement('span');
      icon.className = 'cert-icon';
      icon.textContent = item.icon;
      const type = doc.createElement('span');
      type.className = 'cert-type';
      type.textContent = item.type;
      const strong = doc.createElement('strong');
      strong.textContent = item.title;
      const sub = doc.createElement('span');
      sub.className = 'cert-sub';
      sub.textContent = item.sub;
      const open = doc.createElement('span');
      open.className = 'cert-open';
      open.textContent = 'View details ↗';

      btn.append(icon, type, strong, sub, open);
      grid.append(btn);
      changed = true;
    });
    return changed;
  }

  async function loadPortfolioDoc({ ignoreSaved = false } = {}) {
    setSaveStatus('Loading portfolio…');
    try {
      const response = await fetch(`index.html?ts=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load index.html');
      const html = await response.text();
      const parsedDoc = new DOMParser().parseFromString(html, 'text/html');

      if (!ignoreSaved) {
        const shared = await fetchSharedContent();
        if (shared) applyContentToDoc(parsedDoc, shared);
        const savedLocal = readStorageJson(LOCAL_CONTENT_KEY);
        if (savedLocal) {
          applyContentToDoc(parsedDoc, savedLocal);
          const migratedSpring = syncSpringBootSkillOnce(parsedDoc);
          const migratedCerts = syncDefaultCertificationsOnce(parsedDoc);
          if (migratedSpring || migratedCerts) {
            localStorage.setItem(LOCAL_CONTENT_KEY, JSON.stringify(collectPortfolioContent(parsedDoc)));
          }
        }
      }

      portfolioDoc = parsedDoc;
      syncAllManagers(portfolioDoc);
      setSaveStatus(ignoreSaved ? 'Restored default portfolio content.' : 'Ready', ignoreSaved ? 'saved' : '');
    } catch (err) {
      setSaveStatus(err.message || 'Could not load portfolio data.', 'error');
    }
  }

  async function hashPassword(password) {
    if (window.crypto?.subtle) {
      const bytes = new TextEncoder().encode(password);
      const digest = await window.crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    }
    let hash = 0x811c9dc5;
    for (let i = 0; i < password.length; i += 1) {
      hash ^= password.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return `fnv1a-${(hash >>> 0).toString(16)}`;
  }

  // Admin sign-in with the predefined ID and password, checked in the browser.
  const predefinedAdminId = (cfg.adminEmail || 'ankittiwarione86@gmail.com').trim().toLowerCase();
  const PREDEFINED_PASSWORD_SHA256 = 'bc32a5cc0478d9e2e647349f88f838d979c6d50960f80e3a26174e07c54e01e8';
  const PREDEFINED_PASSWORD_FALLBACK = 'fnv1a-3ce3b791';
  localStorage.removeItem(LOCAL_ADMIN_KEY);

  loginEyebrow.textContent = 'ADMIN ACCESS';
  editorEyebrow.textContent = 'EDITOR · SIGNED IN';
  editorHint.textContent = 'Changes are kept as a draft in this browser. Click Save changes to download content.json, then commit it to the repo to publish.';
  resetContentButton.hidden = false;
  resetLocalAuthBtn.hidden = true;
  loginHelper.hidden = true;

  const renderLocalState = () => {
    const localSession = readStorageJson(LOCAL_SESSION_KEY);
    const signedIn = Boolean(localSession && localSession.email?.toLowerCase() === predefinedAdminId);

    login.hidden = signedIn;
    editor.hidden = !signedIn;

    if (signedIn) {
      loadPortfolioDoc();
      return;
    }

    portfolioDoc = null;
    loginDescription.textContent = 'Sign in with your predefined admin ID and password to open the portfolio dashboard.';
    passwordInput.autocomplete = 'current-password';
    loginSubmit.innerHTML = 'Sign in <span aria-hidden="true">↗</span>';
  };

  renderLocalState();

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password) return;

    const passwordHash = await hashPassword(password);
    const expectedHash = window.crypto?.subtle ? PREDEFINED_PASSWORD_SHA256 : PREDEFINED_PASSWORD_FALLBACK;
    if (email.toLowerCase() !== predefinedAdminId || passwordHash !== expectedHash) {
      status.textContent = 'Invalid admin ID or password.';
      return;
    }

    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ email: predefinedAdminId }));
    emailInput.value = '';
    passwordInput.value = '';
    status.textContent = '';
    renderLocalState();
  });

  logoutButton.addEventListener('click', () => {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    emailInput.value = '';
    passwordInput.value = '';
    status.textContent = 'Signed out.';
    renderLocalState();
  });

  saveButton.addEventListener('click', async () => {
    flushCallbacks.forEach(fn => fn());
    const saved = await persistChanges('Saving…');
    if (!saved) return;
    const content = collectPortfolioContent(getPreviewDoc());
    setSaveStatus('Publishing to the live site…');
    try {
      await publishContentToGitHub(content);
      setSaveStatus('Published. The live site updates after the host redeploys (usually within a minute).', 'saved');
    } catch (error) {
      downloadContentJson(content);
      setSaveStatus(`${error.message} Your edits are kept in this browser and content.json was downloaded as a backup.`, 'error');
    }
  });

  resetContentButton.addEventListener('click', () => {
    localStorage.removeItem(LOCAL_CONTENT_KEY);
    resetCallbacks.forEach(fn => fn());
    loadPortfolioDoc({ ignoreSaved: true });
  });
})();
