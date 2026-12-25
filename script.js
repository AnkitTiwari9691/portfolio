const LOCAL_CONTENT_KEY = 'portfolio_local_content';
const SPRING_BOOT_MIGRATION_KEY = 'portfolio_migration_springboot_v1';
const CERTS_MIGRATION_KEY = 'portfolio_migration_certs_v1';
const SAFE_IMAGE_DATA_URL = /^\s*data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const SAFE_PDF_DATA_URL = /^\s*data:application\/pdf;base64,[a-z0-9+/=\s]+$/i;
const SAFE_DOC_DATA_URL = /^\s*data:application\/(vnd\.openxmlformats-officedocument\.wordprocessingml\.document|msword);base64,[a-z0-9+/=\s]+$/i;
const DANGEROUS_URL = /^\s*(javascript|data|vbscript):/i;

function isLocalPreviewHost() {
  return ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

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

function applyPortfolioContent(content) {
  if (!content || typeof content !== 'object') return;
  for (const region of ['header', 'main', 'footer']) {
    if (typeof content[region] !== 'string') continue;
    const target = document.querySelector(region);
    const template = document.createElement('template');
    template.innerHTML = content[region];
    template.content.querySelectorAll('script,iframe,object,embed').forEach(node => node.remove());
    template.content.querySelectorAll('*').forEach(node => [...node.attributes].forEach(attr => {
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
    }));
    if (target && template.content.firstElementChild) target.replaceWith(template.content.firstElementChild);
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

async function restoreSharedPortfolio() {
  const cfg = window.PORTFOLIO_CMS || {};
  if (!cfg.url || !cfg.anonKey) {
    if (!isLocalPreviewHost()) return;
    try {
      const saved = localStorage.getItem(LOCAL_CONTENT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        applyPortfolioContent(parsed);
        const migratedSpring = syncSpringBootSkillOnce(document);
        const migratedCerts = syncDefaultCertificationsOnce(document);
        if (migratedSpring || migratedCerts) {
          const mainEl = document.querySelector('main');
          if (mainEl) {
            parsed.main = mainEl.outerHTML;
            localStorage.setItem(LOCAL_CONTENT_KEY, JSON.stringify(parsed));
          }
        }
      }
    } catch (error) {
      console.info('Local portfolio preview content could not be restored.', error);
    }
    return;
  }
  try {
    const endpoint = `${cfg.url.replace(/\/$/, '')}/rest/v1/portfolio_content?id=eq.main&select=content`;
    const response = await fetch(endpoint, { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` } });
    if (!response.ok) return;
    const rows = await response.json();
    applyPortfolioContent(rows?.[0]?.content);
  } catch (error) {
    console.info('Shared portfolio content is unavailable; showing the published default.', error);
  }
}

function dataUrlToBlobUrl(dataUrl, fallbackMime = 'application/octet-stream') {
  const [header = '', base64 = ''] = String(dataUrl).split(',');
  const mimeMatch = header.match(/^data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

function attachMediaDialogController(dialog, {
  titleSelector = '#dialog-title',
  pdfTitle = 'Document PDF preview',
  downloadLabel = 'Download ↗',
  externalLabel = 'Open link ↗',
  defaultSlug = 'file'
} = {}) {
  let dialogImage = dialog.querySelector('.dialog-image');
  if (!dialogImage) {
    dialogImage = document.createElement('img');
    dialogImage.className = 'dialog-image';
    dialogImage.hidden = true;
    dialog.querySelector('.dialog-detail')?.after(dialogImage);
  }
  let dialogPdf = dialog.querySelector('.dialog-pdf');
  if (!dialogPdf) {
    dialogPdf = document.createElement('iframe');
    dialogPdf.className = 'dialog-pdf';
    dialogPdf.title = pdfTitle;
    dialogPdf.hidden = true;
    dialogImage.after(dialogPdf);
  }
  let dialogActions = dialog.querySelector('.dialog-actions');
  if (!dialogActions) {
    dialogActions = document.createElement('div');
    dialogActions.className = 'dialog-actions';
    dialogActions.hidden = true;
    dialogPdf.after(dialogActions);
  }
  let dialogDownload = dialog.querySelector('.dialog-download');
  if (!dialogDownload) {
    dialogDownload = document.createElement('a');
    dialogDownload.className = 'dialog-download button button-primary';
    dialogDownload.setAttribute('download', '');
    dialogDownload.textContent = downloadLabel;
    dialogDownload.hidden = true;
    dialogActions.append(dialogDownload);
  }
  let dialogVerify = dialog.querySelector('.dialog-verify');
  if (!dialogVerify) {
    dialogVerify = document.createElement('a');
    dialogVerify.className = 'dialog-verify button button-quiet';
    dialogVerify.target = '_blank';
    dialogVerify.rel = 'noreferrer';
    dialogVerify.textContent = externalLabel;
    dialogVerify.hidden = true;
    dialogActions.append(dialogVerify);
  } else if (dialogVerify.parentElement !== dialogActions) {
    dialogActions.append(dialogVerify);
  }
  const dialogNote = dialog.querySelector('.dialog-note');

  const blobUrls = [];
  const releaseBlobUrls = () => {
    while (blobUrls.length) URL.revokeObjectURL(blobUrls.pop());
    dialogPdf.removeAttribute('src');
  };
  dialog.addEventListener('close', releaseBlobUrls);
  dialog.querySelector('.dialog-close')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

  return ({ title, detail, imageSrc = '', pdfSrc = '', fileName = '', externalUrl = '' }) => {
    releaseBlobUrls();
    const safeSlug = (title || defaultSlug).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || defaultSlug;
    const titleEl = dialog.querySelector(titleSelector);
    const detailEl = dialog.querySelector('.dialog-detail');
    if (titleEl) titleEl.textContent = title;
    if (detailEl) detailEl.textContent = detail;

    let downloadHref = '';
    if (imageSrc) {
      dialogImage.src = imageSrc;
      dialogImage.alt = `${title} preview`;
      dialogImage.hidden = false;
      if (SAFE_IMAGE_DATA_URL.test(imageSrc)) {
        try {
          const imgBlobUrl = dataUrlToBlobUrl(imageSrc, 'image/png');
          blobUrls.push(imgBlobUrl);
          downloadHref = imgBlobUrl;
        } catch {
          downloadHref = imageSrc;
        }
      } else {
        downloadHref = imageSrc;
      }
    } else {
      dialogImage.removeAttribute('src');
      dialogImage.alt = '';
      dialogImage.hidden = true;
    }

    let pdfUrl = '';
    if (pdfSrc) {
      if (SAFE_PDF_DATA_URL.test(pdfSrc)) {
        try {
          pdfUrl = dataUrlToBlobUrl(pdfSrc, 'application/pdf');
          blobUrls.push(pdfUrl);
        } catch {
          pdfUrl = '';
        }
      } else if (!DANGEROUS_URL.test(pdfSrc)) {
        pdfUrl = pdfSrc;
      }
    }

    if (pdfUrl) {
      dialogPdf.src = pdfUrl;
      dialogPdf.hidden = false;
      downloadHref = pdfUrl;
    } else {
      dialogPdf.removeAttribute('src');
      dialogPdf.hidden = true;
    }

    if (downloadHref) {
      const imgExtMatch = String(imageSrc || '').match(/^data:image\/(png|jpe?g|webp|gif);/i);
      const fallbackImgExt = imgExtMatch ? (imgExtMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : imgExtMatch[1].toLowerCase()) : 'png';
      dialogDownload.href = downloadHref;
      dialogDownload.download = fileName || `${safeSlug}.${pdfUrl ? 'pdf' : fallbackImgExt}`;
      dialogDownload.hidden = false;
    } else {
      dialogDownload.removeAttribute('href');
      dialogDownload.hidden = true;
    }

    if (externalUrl && !DANGEROUS_URL.test(externalUrl)) {
      dialogVerify.href = externalUrl;
      dialogVerify.hidden = false;
    } else {
      dialogVerify.removeAttribute('href');
      dialogVerify.hidden = true;
    }

    const hasMedia = Boolean(imageSrc || pdfUrl);
    dialog.classList.toggle('has-image', Boolean(imageSrc));
    dialog.classList.toggle('has-media', hasMedia);
    dialogActions.hidden = !(hasMedia || (externalUrl && !DANGEROUS_URL.test(externalUrl)));
    if (dialogNote) dialogNote.hidden = Boolean(hasMedia || (externalUrl && !DANGEROUS_URL.test(externalUrl)));
    dialog.showModal();
  };
}

function setupCertificateDialog(dialog) {
  const openDialog = attachMediaDialogController(dialog, {
    titleSelector: '#dialog-title',
    pdfTitle: 'Certificate PDF preview',
    downloadLabel: 'Download certificate ↗',
    externalLabel: 'Verify certificate ↗',
    defaultSlug: 'certificate'
  });

  document.querySelectorAll('.certificate-card').forEach(card => card.addEventListener('click', () => {
    const title = card.dataset.certificate || card.querySelector('strong')?.textContent || 'Certificate';
    const detail = card.dataset.detail || card.querySelector('.cert-sub')?.textContent || '';
    const imageSrc = isSafeMediaUrl(card.dataset.image, true, false) ? (card.dataset.image || '').trim() : '';
    const rawFile = isSafeMediaUrl(card.dataset.file, false, true) ? (card.dataset.file || '').trim() : '';
    const verifyUrl = isSafeMediaUrl(card.dataset.verify, false, false) ? (card.dataset.verify || '').trim() : '';
    openDialog({
      title,
      detail,
      imageSrc,
      pdfSrc: rawFile,
      fileName: card.dataset.filename || '',
      externalUrl: verifyUrl
    });
  }));
}

function setupResumeAction() {
  const resumeBtn = document.querySelector('#home .hero-actions a[data-resume-link], #home .hero-actions a[download], #home .hero-actions .button-quiet');
  if (!resumeBtn || resumeBtn.hidden) return;

  const rawHref = (resumeBtn.getAttribute('href') || '').trim();
  const dataImage = isSafeMediaUrl(resumeBtn.dataset.image, true, false) ? (resumeBtn.dataset.image || '').trim() : '';
  const dataFile = isSafeMediaUrl(resumeBtn.dataset.file, false, true, true) ? (resumeBtn.dataset.file || '').trim() : '';
  const imageSrc = dataImage || (isImageMedia(rawHref) && isSafeMediaUrl(rawHref, true) ? rawHref : '');
  const fileSrc = dataFile || ((isPdfMedia(rawHref) || isDocMedia(rawHref)) && isSafeMediaUrl(rawHref, false, true, true) ? rawHref : '');
  const fileName = (resumeBtn.dataset.filename || '').trim() || fileNameFromUrl(rawHref);

  if (fileSrc && SAFE_DOC_DATA_URL.test(fileSrc)) {
    try {
      const docBlobUrl = dataUrlToBlobUrl(fileSrc);
      resumeBtn.href = docBlobUrl;
      resumeBtn.download = fileName || 'Ankit_Tiwari_Resume.docx';
      window.addEventListener('pagehide', () => URL.revokeObjectURL(docBlobUrl), { once: true });
    } catch (error) {
      console.info('Could not prepare uploaded resume document.', error);
    }
    return;
  }

  const pdfSrc = fileSrc && isPdfMedia(fileSrc) ? fileSrc : '';
  if (!imageSrc && !pdfSrc) return;

  let dialog = document.querySelector('.resume-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'resume-dialog';
    dialog.setAttribute('aria-labelledby', 'resume-dialog-title');
    dialog.innerHTML = '<button class="dialog-close" aria-label="Close resume">×</button><span class="eyebrow">RESUME</span><div class="dialog-icon">◈</div><h3 id="resume-dialog-title">Ankit Tiwari — Resume</h3><p class="dialog-detail"></p><img class="dialog-image" src="" alt="" hidden><div class="dialog-actions" hidden><a class="dialog-download button button-primary" href="#" download hidden>Download resume <span aria-hidden="true">↗</span></a><a class="dialog-verify button button-quiet" href="#" target="_blank" rel="noreferrer" hidden>Open file <span aria-hidden="true">↗</span></a></div>';
    (document.querySelector('#home') || document.querySelector('main') || document.body).append(dialog);
  }

  const openResumeDialog = attachMediaDialogController(dialog, {
    titleSelector: '#resume-dialog-title',
    pdfTitle: 'Resume PDF preview',
    downloadLabel: 'Download resume ↗',
    externalLabel: 'Open file ↗',
    defaultSlug: 'ankit-tiwari-resume'
  });

  const externalUrl = rawHref && rawHref !== '#resume' && rawHref !== '#home' && !rawHref.startsWith('data:') ? rawHref : '';
  resumeBtn.addEventListener('click', event => {
    event.preventDefault();
    openResumeDialog({
      title: 'Ankit Tiwari — Resume',
      detail: fileName || (imageSrc ? 'Resume image preview' : 'Resume PDF preview'),
      imageSrc,
      pdfSrc,
      fileName,
      externalUrl
    });
  });
}

async function startPortfolio() {
  await restoreSharedPortfolio();
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');
      nav.classList.toggle('open', !expanded);
    });
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation');
      nav.classList.remove('open');
    }));
  }

  const dialog = document.querySelector('.certificate-dialog');
  if (dialog) setupCertificateDialog(dialog);
  setupResumeAction();

  const portrait = document.querySelector('.avatar-photo');
  if (portrait) {
    const showPortrait = () => {
      if (portrait.naturalWidth > 0) {
        portrait.hidden = false;
        portrait.closest('.avatar-card')?.classList.add('has-photo');
      }
    };
    portrait.addEventListener('load', showPortrait);
    portrait.addEventListener('error', () => {
      portrait.hidden = true;
      portrait.closest('.avatar-card')?.classList.remove('has-photo');
    });
    if (portrait.complete) showPortrait();
  }
  document.documentElement.dataset.portfolioReady = 'true';
  window.dispatchEvent(new Event('portfolio:ready'));
}

startPortfolio();
