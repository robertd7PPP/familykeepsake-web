(() => {
  'use strict';

  const $ = s => document.querySelector(s),
    all = s => [...document.querySelectorAll(s)],
    art = key => '/media/' + key + '.webp',
    fullImage = key => art('full/' + key);
  const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function reveal(node, mode = 'slide') {
    if (!motion() || !node.animate) return;
    let keyframes = {
      slide: [{
        opacity: .48,
        translate: '0 9px'
      }, {
        opacity: 1,
        translate: '0 0'
      }],
      swap: [{
        opacity: .32,
        transform: 'scale(.975) translateY(-6px)'
      }, {
        opacity: 1,
        transform: 'scale(1)'
      }],
      book: [{
        opacity: .12,
        transform: 'perspective(800px) rotateY(-48deg)'
      }, {
        opacity: 1,
        transform: 'perspective(800px) rotateY(0)'
      }]
    };
    node.animate(keyframes[mode], {
      duration: mode === 'book' ? 420 : 300,
      easing: 'ease-out'
    });
  }
  // The opening and gallery have lighter source sets. Never leave another
  // image's srcset in place when moving to a different stage of a story.
  const initialImages = new Map();
  for (const image of all('img[srcset]')) {
    const key = image.getAttribute('src').split('/').pop().replace('.webp', '');
    initialImages.set(key, [image.srcset, image.sizes]);
  }

  function swapImage(image, key) {
    const sources = initialImages.get(key);
    if (sources) {
      image.sizes = sources[1];
      image.srcset = sources[0];
    } else {
      image.removeAttribute('srcset');
      image.removeAttribute('sizes');
    }
    image.removeAttribute('width');
    image.removeAttribute('height');
    image.src = art(key);
  }

  function set(el, k, alt, full = k, caption = alt) {
    const pn = $(el),
      img = pn.querySelector('img');
    swapImage(img, k);
    img.alt = alt;
    pn.dataset.zoom = full;
    pn.dataset.caption = caption;
    reveal(img);
  }

  function btn(label, act, par, style = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = act;
    b.className = style;
    if (par) par.append(b);
    return b;
  }

  function selected(nodes, index) {
    nodes.forEach((b, i) => b.setAttribute('aria-pressed', i === index));
  }

  function bind(selector, fn) {
    const tabs = all(selector);
    tabs.forEach((b, n) => b.addEventListener('click', () => fn(n, b)));
    return tabs;
  }

  // Zoom and both silent films share the same accessible viewer.
  const dialog = $('#viewer'),
    canvas = $('#canvas'),
    tools = $('#tools');
  let origin = null,
    resetZoom;

  function show(title, from) {
    origin = from;
    $('#viewtitle').textContent = title;
    canvas.className = '';
    canvas.replaceChildren();
    tools.replaceChildren();
    if (!dialog.open) dialog.showModal();
    $('#shut').focus({
      preventScroll: true
    });
  }
  $('#shut').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    dialog.querySelector('.filmPicker')?.remove();
    canvas.querySelector('video')?.pause();
    canvas.replaceChildren();
    tools.replaceChildren();
    resetZoom = null;
    if (origin?.isConnected) origin.focus({
      preventScroll: true
    });
  });
  dialog.onclick = e => {
    if (e.target === dialog || e.target === canvas) dialog.close();
  };

  function enlarge(from, key, label) {
    show(label, from);
    const im = new Image();
    im.src = fullImage(key);
    im.alt = label;
    canvas.append(im);
    im.draggable = false;
    let large = false;
    const control = btn('Zoom in', () => resize(!large), tools);
    control.disabled = !im.naturalWidth;
    function resize(isBig, pos) {
      if (!im.naturalWidth) return;
      large = isBig;
      let w = canvas.clientWidth,
        h = canvas.clientHeight,
        fit = Math.min(w / im.naturalWidth, h / im.naturalHeight);
      let factor = Math.max(2.1, Math.min(4.5, .93 * w / (im.naturalWidth * fit)));
      canvas.classList.toggle('large', large);
      control.textContent = large ? 'Zoom out' : 'Zoom in';
      if (large) {
        im.style.width = Math.ceil(im.naturalWidth * fit * factor) + 'px';
        im.style.height = Math.ceil(im.naturalHeight * fit * factor) + 'px';
      } else {
        im.style.cssText = '';
      }
      canvas.scrollLeft = Math.max(0, im.clientWidth * (pos?.x ?? .5) - w / 2);
      canvas.scrollTop = Math.max(0, im.clientHeight * (pos?.y ?? .5) - h / 2);
    }
    resetZoom = () => resize(false);
    im.onload = () => {
      if (im.isConnected) {
        control.disabled = false;
        resize(large);
      }
    };
    im.onclick = e => {
      if (large || !im.naturalWidth) return resize(false);
      const rect = im.getBoundingClientRect(),
        fit = Math.min(rect.width / im.naturalWidth, rect.height / im.naturalHeight);
      const x = .5 + (e.clientX - rect.x - rect.width / 2) / (fit * im.naturalWidth),
        y = .5 + (e.clientY - rect.y - rect.height / 2) / (fit * im.naturalHeight);
      if (Math.min(x, 1 - x, y, 1 - y) < 0) return dialog.close();
      resize(true, {
        x,
        y
      });
    };
    canvas.tabIndex = 0;
  }
  addEventListener('resize', () => resetZoom?.());
  dialog.addEventListener('keydown', e => {
    if (!canvas.querySelector('img')) return;
    if (['+', '=', '-'].includes(e.key) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      if (canvas.classList.contains('large') === (e.key === '-')) tools.querySelector('button').click();
    }
    if (canvas.classList.contains('large') && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      canvas.scrollBy({
        ArrowLeft: [-90, 0],
        ArrowRight: [90, 0],
        ArrowUp: [0, -90],
        ArrowDown: [0, 90]
      }[e.key][0], {
        ArrowUp: -90,
        ArrowDown: 90
      }[e.key] || 0);
    }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-zoom],[data-for]');
    if (!b) return;
    const source = b.dataset.for ? document.getElementById(b.dataset.for) : b;
    if (source?.dataset.zoom) enlarge(b, source.dataset.zoom, source.dataset.caption || source.querySelector('img')?.alt || 'FamilyKeepsake');
  });

  function movie(from) {
    let film = from.dataset.film;
    show(film === 'Capture' ? 'Saving Kaylee’s robot' : 'Everything they make, kept.', from);
    const v = document.createElement('video');
    v.controls = true;
    v.playsInline = true;
    v.muted = true;
    v.setAttribute('aria-label', film + ' · silent film');
    canvas.append(v);
    const editions = ['iphone', 'duo', 'ipad'];
    let active = -1,
      request = null;
    const picker = document.createElement('div');
    picker.className = 'filmPicker';
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', 'Film');
    tools.before(picker);
    const editNames = ['Explainer', 'Capture'];
    const edits = ['Overview · 30 sec', 'Capture · 25.5 sec'].map((text, i) => btn(text, () => {
      if (editNames[i] === film) return;
      film = editNames[i];
      selected(edits, i);
      $('#viewtitle').textContent = i ? 'Saving Kaylee’s robot' : 'Everything they make, kept.';
      choose(active, true);
    }, picker));
    selected(edits, editNames.indexOf(film));
    const buttons = ['iPhone', 'iPhone Duo', 'iPad'].map((name, n) => btn(name, () => choose(n), tools));
    const link = document.createElement('a');
    link.textContent = 'Open MP4 ↗';
    link.target = '_blank';
    link.rel = 'noopener';
    tools.append(link);
    function choose(n, fresh = false) {
      if (active === n && !fresh) return;
      const stamp = fresh ? 0 : request?.stamp ?? (v.currentTime || 0),
        playing = fresh || (request?.playing ?? (active === -1 || !v.paused));
      active = n;
      request = {
        stamp,
        playing
      };
      selected(buttons, n);
      v.pause();
      const file = editions[n] + '-' + film;
      v.setAttribute('aria-label', film + ' · silent film');
      v.poster = art(file);
      v.src = link.href = '/media/' + file + '.mp4';
      v.onloadedmetadata = () => {
        if (v.isConnected && n === active) {
          v.currentTime = Math.min(stamp, v.duration);
          request = null;
        }
      };
      if (playing) v.play().catch(() => {});
    }
    choose(innerWidth > 720 ? 2 : 0);
  }
  all('[data-film]').forEach(b => b.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.showModal) return;
    event.preventDefault();
    movie(b);
  }));
  document.documentElement.classList.add('interactive');

  function keep(el, position = 'nearest') {
    const r = el.getBoundingClientRect(),
      bar = $('.sitebar').offsetHeight;
    if (r.top < bar - 1 || r.bottom > innerHeight + 1) {
      let available = innerHeight - bar - 17;
      let adjust = position === 'center' ? r.height <= available ? (innerHeight + bar - r.height) / 2 : innerHeight - r.height - 9 : bar + 8;
      scrollBy({
        top: r.top - adjust,
        behavior: motion() ? 'smooth' : 'instant'
      });
    }
  }

  // Change the fridge, follow a capture, and return to the collection.
  let changed = false;
  $('#replace').onclick = e => {
    changed = !changed;
    const image = $('.door img');
    swapImage(image, changed ? 'art-ending' : 'art-improved');
    image.alt = changed ? 'The green painting in the rooster’s place' : 'The rooster painting on the fridge';
    if (changed) set('#heroPhone', 'mar', 'The yellow rooster is still in Rewind', 'mar', 'The rooster in Rewind · March 2026');else set('#heroPhone', 'relive', 'Drawings and builds grouped under 2026 in Relive', 'relive', 'Relive · the 2026 collection');
    $('#fridgeUpdate').textContent = changed ? 'The green painting takes its place. The rooster is still in Rewind.' : 'The rooster is back on the fridge.';
    e.currentTarget.textContent = changed ? 'Put it back ↺' : 'Change the painting →';
    $('.kitchen').classList.toggle('changed', changed);
    $('.lead .trust').textContent = changed ? 'The rooster’s still there in Rewind.' : 'Your files. Your iCloud. No subscription.';
    if (motion() && image.animate) image.animate([{
      opacity: .6
    }, {
      opacity: 1
    }], {
      duration: 380
    });
  };
  const shots = [['Photo', 'Take a photo', 'camera', null, 'Kaylee’s finished her robot. Tomorrow the same bricks will be something else.', 'See what it spotted →'], ['Details', 'It even spots the propeller', 'choosing', 'suggestion', 'Apple Intelligence suggests “Creation” and spots the propeller. You can change the details before saving.', 'Choose Kaylee →'], ['Kaylee', 'Choose who made it', 'kaylee', 'initials', 'There’s no signature on this build. The parent chooses Kaylee and checks the date, 5 September 2026.', 'Add “robot” →'], ['Edit', 'Add your own words', 'change', 'typed', 'The parent adds “robot” to the description. Now “robot” and “propeller” can both help you find it.', 'Add a voice note →'], ['Voice', 'Keep the story too', 'voice', 'words', 'A parent records a few words. When on-device transcription is available you can edit and search the text too.', 'Save the robot →'], ['Saved', 'The blocks went back. The robot stayed.', 'saved', 'fullCard', 'The blocks went back. The robot stayed. In the app, open Kaylee’s keepsake to hear the voice note again.', 'Find the robot ↓']];
  let current = 0;
  const steps = bind(".captureSteps button", i => {
    drawShot(i);
    keep($(".shoot"), "center");
  });

  function drawShot(i) {
    current = i;
    selected(steps, i);
    const [name, heading, full, part, caption, next] = shots[i];
    $('.shoot').dataset.current = i;
    set('#capturePhoto', full, heading, full, 'Kaylee’s robot · ' + name);
    $('#captureField').hidden = !part;
    const closer = $('.shoot .zoom');
    closer.dataset.for = part && i === 1 ? 'captureField' : 'capturePhoto';
    if (part) set('#captureField', part, caption, part, 'Detail · ' + heading);
    $('#captureCaption').textContent = caption;
    $('#advance').textContent = next;
    $('#again').hidden = i !== 5;
    if (i === 2) $('#captureField').dataset.caption = 'Kaylee · 5 September 2026';
  }
  $('#advance').onclick = () => {
    if (current < 5) {
      drawShot(current + 1);
      keep($('.shoot'), 'center');
    } else {
      search('propeller');
      $('#try').scrollIntoView({
        block: 'start'
      });
      $('#try').tabIndex = -1;
      $('#try').focus({
        preventScroll: true
      });
    }
  };
  $('#again').onclick = () => {
    drawShot(0);
    $('#advance').focus({
      preventScroll: true
    });
    keep($('.shoot'), 'center');
  };

  function jumpVoice() {
    if (location.hash === '#voice') drawShot(4);
  }
  addEventListener('hashchange', jumpVoice);
  jumpVoice();
  const libs = bind('[data-library]', i => {
    selected(libs, i);
    const alt = i ? 'On a wide screen you can add a keepsake and see the collection side by side.' : 'Browse by child, type or favourite, with everything grouped by year.';
    const file = i ? 'duo-queue-count' : 'ipad-relive';
    $('.realDisplay').classList.toggle('wideView', !!i);
    set('#reliveView', file, alt, file, i ? 'Capture and Relive · open iPhone Duo' : 'Relive · three years on iPad');
    $('#libraryLabel').textContent = alt;
    keep($('.gallery'), 'center');
  });

  // Sixteen example keepsakes and the two documents' recognised text.
  const collection = [{
    "i": 0,
    "children": ["Ashton"],
    "summary": "A red poppy against a purple background.",
    "year": 2025,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 1,
    "children": ["Kaylee", "Ashton"],
    "summary": "Thick green, blue and yellow brush strokes in a painting made together.",
    "year": 2025,
    "month": 10,
    "day": 12,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 2,
    "children": ["Kaylee"],
    "summary": "A colorful painting of a rooster with a yellow background and red comb.",
    "year": 2026,
    "month": 3,
    "day": 11,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 3,
    "children": ["Ashton"],
    "summary": "A two-storey Minecraft house with a stone roof and trees beside the path.",
    "year": 2025,
    "type": "Creation",
    "words": ""
  }, {
    "i": 4,
    "children": ["Kaylee"],
    "summary": "A penguin wearing a red Christmas hat beside a wrapped present.",
    "year": 2025,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 5,
    "children": ["Ashton"],
    "summary": "A red and black flower with a green stem on a yellow background.",
    "year": 2024,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 6,
    "children": ["Ashton"],
    "summary": "A LEGO neighbourhood with homes, gardens, a blue car and a delivery truck.",
    "year": 2026,
    "month": 6,
    "day": 7,
    "type": "Creation",
    "words": ""
  }, {
    "i": 7,
    "children": ["Kaylee"],
    "summary": "Colourful watercolour shapes separated by bold black lines.",
    "year": 2026,
    "month": 2,
    "day": 9,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 8,
    "children": ["Ashton"],
    "summary": "A red, orange and yellow lobster against a green and blue background.",
    "year": 2025,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 9,
    "children": ["Kaylee"],
    "summary": "A red and orange dolphin swimming through blue and green water.",
    "year": 2025,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 10,
    "children": ["Kaylee"],
    "summary": "A painted duck with detailed feathers floating on bright blue water.",
    "year": 2026,
    "month": 8,
    "type": "Artwork",
    "words": ""
  }, {
    "i": 11,
    "children": ["Ashton"],
    "summary": "A handmade ferry beside a wooden jetty, with bubble wrap for the sea.",
    "year": 2026,
    "type": "Creation",
    "words": ""
  }, {
    "i": 12,
    "children": ["Kaylee"],
    "summary": "A colorful Lego creation of a cartoonish figure/robot with a propeller.",
    "year": 2026,
    "month": 9,
    "day": 5,
    "type": "Creation",
    "words": ""
  }, {
    "i": 13,
    "children": ["Kaylee"],
    "summary": "Writer Award for an incredible writing challenge story.",
    "year": 2025,
    "month": 6,
    "day": 14,
    "type": "Certificate",
    "words": "SOMERFIELD PRIMARY WRITER AWARD AWARDED TO Kaylee for an incredible writing challenge story"
  }, {
    "i": 14,
    "children": ["Ashton"],
    "summary": "Term Two report from Somerfield Primary.",
    "year": 2025,
    "month": 5,
    "day": 1,
    "type": "School report",
    "words": "SOMERFIELD PRIMARY Ashton TERM TWO PROGRESS REPORT 2025"
  }, {
    "i": 15,
    "children": ["Kaylee", "Ashton"],
    "summary": "A colorful structure made from wooden blocks.",
    "year": 2016,
    "month": 12,
    "day": 30,
    "type": "Creation",
    "words": ""
  }];
  const query = $('#q'),
    grid = $('#matchesGrid'),
    found = $('#found'),
    tags = all('[data-query]');
  const clean = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const month = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const when = c => [c.day, month[c.month], c.year].filter(Boolean).join(' ');
  const info = c => c.children.join(' & ') + ' · ' + c.type + ' · ' + when(c);
  let terms = [],
    returned = [];

  function mark(container, text) {
    const hay = clean(text),
      yes = Array(text.length).fill(false);
    for (const t of terms) for (let i = hay.indexOf(t); i >= 0; i = hay.indexOf(t, i + t.length)) for (let j = i; j < i + t.length; j++) yes[j] = true;
    for (let i = 0; i < text.length;) {
      let j = i + 1;
      while (j < text.length && yes[i] === yes[j]) j++;
      const bit = document.createElement(yes[i] ? 'mark' : 'span');
      bit.textContent = text.slice(i, j);
      container.append(bit);
      i = j;
    }
  }
  // Search only the saved fields of the sample. Use the original images
  // when someone explicitly enlarges a result.

  function openItem(c, user = false) {
    const key = 'work' + c.i;
    found.hidden = false;
    found.replaceChildren();
    grid.hidden = true;
    let picture = btn('', () => enlarge(picture, key, info(c)), found, 'resultPic');
    picture.innerHTML = '<img alt="" src="' + art(key) + '"><span class="zoom">Enlarge</span>';
    picture.querySelector('img').alt = c.summary;
    const body = document.createElement('div');
    found.append(body);
    const by = document.createElement('p');
    by.className = 'by';
    mark(by, info(c));
    body.append(by);
    const desc = document.createElement('h4');
    mark(desc, c.summary);
    body.append(desc);
    if (c.words) {
      const quote = document.createElement('p');
      quote.className = 'recognised';
      quote.textContent = 'Recognised on the page · ';
      mark(quote, c.words);
      body.append(quote);
    }
    const reason = document.createElement('p');
    const places = [];
    if (terms.some(t => clean(c.summary).includes(t))) places.push('the description');
    if (terms.some(t => clean(c.words).includes(t))) places.push('the printed words');
    if (terms.some(t => clean(c.children.join(' ')).includes(t))) places.push('the child’s name');
    if (terms.some(t => String(c.year).includes(t))) places.push('the year');
    if (terms.some(t => clean(c.type).includes(t))) places.push('the type');
    reason.textContent = terms.length ? 'Found in ' + places.join(', ').replace(/, ([^,]+)$/, ' and $1') + '.' : '';
    if (reason.textContent) body.append(reason);
    const row = document.createElement('div');
    row.className = 'row';
    body.append(row);
    if (c.i === 12) btn('See the saved robot →', e => enlarge(e.currentTarget, 'saved', 'Kaylee’s robot in Relive · 5 Sep 2026'), row, 'pill');else if (c.i === 1) btn('See both artists →', e => enlarge(e.currentTarget, 'together', 'Saved together · 12 Oct 2025'), row, 'pill');else if (c.i === 2) btn('See it in Rewind →', e => enlarge(e.currentTarget, 'ipad-chicken', 'Rewind · March 2026'), row, 'pill');else if (c.i === 15) btn('See it in Rewind →', e => enlarge(e.currentTarget, 'take54', 'Rewind · December 2016'), row, 'pill');else if ([13, 14].includes(c.i)) btn('See the Explore example →', e => enlarge(e.currentTarget, c.i === 13 ? 'school' : 'search-report', c.i === 13 ? 'Explore · Writer' : 'Explore · progress'), row, 'pill');
    if (returned.length > 1) btn('Back to results', () => {
      grid.hidden = false;
      found.hidden = true;
      const b = grid.querySelector('[data-id="' + c.i + '"]');
      b.focus({
        preventScroll: true
      });
      keep(b, 'center');
    }, row, 'line');else btn('Browse all 16', () => {
      search('');
      $('.result').focus({
        preventScroll: true
      });
      keep($('.collectionBody'), 'center');
    }, row, 'line');
    if (user) {
      found.tabIndex = -1;
      found.focus({
        preventScroll: true
      });
      keep(found, 'center');
    }
    reveal(found);
  }

  // The film and sample collection are separate sources. Keep their matches distinct.
  const recordedWords = $('#voice blockquote').textContent.trim().replace(/^[“]|[”]$/g, '');
  const filmedRobot = collection.find(c => c.i === 12);
  const bird = collection.find(c => c.i === 2);
  const savedText = c => clean([c.children.join(' '), c.year, c.type, c.summary, c.words].join(' '));
  const matchesTerms = (text, words) => words.every(t => text.includes(t));

  function extraEvidence(value) {
    const note = $('#voiceClue'),
      hint = $('#birdClue');
    note.hidden = hint.hidden = true;
    if (returned.length) return;
    const spoken = clean(recordedWords);
    if (terms.some(t => spoken.includes(t)) && matchesTerms(savedText(filmedRobot) + ' ' + spoken, terms)) {
      $('#matches').textContent = '1 match · Capture film';
      $('#noResults').hidden = true;
      note.hidden = false;
      const author = note.querySelector('.by'),
        quote = note.querySelector('h4');
      author.replaceChildren();
      quote.replaceChildren();
      mark(author, info(filmedRobot));
      mark(quote, '“' + recordedWords + '”');
      return;
    }
    // Provide a visible way to try the actual saved term without silently changing the query.
    const alternative = value.trim().split(/\s+/).map(t => clean(t) === 'chicken' ? 'rooster' : t).join(' ');
    if (terms.includes('chicken') && matchesTerms(savedText(bird), clean(alternative).split(' '))) {
      hint.hidden = false;
      $('#noResults').hidden = true;
      const retry = $('#retry');
      retry.textContent = 'Search for “' + alternative + '” →';
      retry.onclick = () => {
        search(alternative);
        found.tabIndex = -1;
        found.focus({
          preventScroll: true
        });
        keep(found, 'center');
      };
    }
  }

  function search(value) {
    if (query.value !== value) query.value = value;
    const word = clean(value.trim());
    terms = word.split(/\s+/).filter(Boolean);
    tags.forEach(b => b.setAttribute('aria-pressed', clean(b.dataset.query) === word));
    returned = collection.filter(c => {
      return matchesTerms(savedText(c), terms);
    }).sort((a, b) => b.year - a.year || (b.month || 0) - (a.month || 0) || (b.day || 0) - (a.day || 0));
    $('#matches').textContent = terms.length ? returned.length + ' ' + (returned.length === 1 ? 'match' : 'matches') + ' in 16 keepsakes' : 'All 16 keepsakes';
    grid.replaceChildren();
    grid.hidden = returned.length <= 1;
    found.hidden = true;
    $('#noResults').hidden = returned.length > 0;
    extraEvidence(value);
    if (returned.length === 1) return openItem(returned[0]);
    for (const c of returned) {
      const b = btn('', () => openItem(c, true), grid, 'result');
      b.dataset.id = c.i;
      const im = new Image();
      im.loading = 'lazy';
      im.src = art('work' + c.i);
      im.alt = c.summary;
      b.append(im);
      const t = document.createElement('span');
      mark(t, c.children.join(' & ') + ' · ' + c.year);
      b.append(t);
    }
    grid.scrollTop = 0;
  }
  $('#example').onsubmit = e => {
    e.preventDefault();
    search(query.value);
    query.blur();
    keep($('.collectionBody'), 'center');
  };
  $('#browseAll').onclick = () => {
    search('');
    $('.result').focus({
      preventScroll: true
    });
    keep($('.collectionBody'), 'center');
  };
  query.oninput = () => search(query.value);
  tags.forEach(b => b.onclick = () => {
    search(b.dataset.query);
    keep($('.collectionBody'), 'center');
  });
  $('#resetSearch').onclick = () => {
    search('propeller');
    keep($('.collection'), 'center');
  };
  if (query.value !== 'propeller') search(query.value);

  // Shared artwork and school documents.
  let savedPair = false;

  function showPair(value) {
    savedPair = value;
    const root = $('.painting');
    root.classList.toggle('cardMode', value);
    if (value) set('#artists', 'both', 'The saved green painting with both artists on 12 October 2025', 'together', 'Saved once · Kaylee and Ashton');else set('#artists', 'sign', 'Kaylee and Ashton selected for one painting', 'joint', 'Edit · both artists selected');
    $('#seeJoint').textContent = value ? 'See both names ↺' : 'See the saved painting →';
  }
  $('#seeJoint').onclick = () => {
    showPair(!savedPair);
    keep($('.jointExample'), 'center');
  };
  const ownerTabs = bind('[data-owner]', i => {
    owner(i);
    keep($('#sharedWorks'), 'center');
  });

  function owner(i) {
    selected(ownerTabs, i);
    const child = ownerTabs[i].dataset.owner;
    const featured = [1, 2, 6, 10, 8, 12, 0, 7, 9, 15, 14, 13, 11, 4, 5, 3];
    const group = featured.filter(k => child === 'all' || collection[k].children.includes(child));
    const slot = $('#sharedWorks');
    slot.replaceChildren();
    for (let n of group.slice(0, 4)) {
      const item = collection[n];
      const b = btn('', () => enlarge(b, n === 1 ? 'together' : 'work' + n, info(item)), slot);
      b.setAttribute('aria-label', 'Enlarge ' + item.summary + ' ' + info(item));
      b.innerHTML = '<img src="' + art('work' + n) + '" alt="">';
    }
    $('#sharedCaption').textContent = i ? 'Four of ' + child + '’s ' + group.length + ' sample keepsakes. The green painting is still here.' : 'Four of the 16 samples. Look for the green painting under either name.';
    reveal(slot);
  }
  for (const b of all('#sharedWorks button')) {
    b.onclick = () => enlarge(b, b.dataset.photo, b.getAttribute('aria-label').slice(8));
  }
  let doc = 0;
  const papers = bind('[data-paper]', i => paper(i));

  function paper(i) {
    doc = i;
    selected(papers, i);
    $('.deskArt').classList.toggle('report', !!i);
    set('#sheet', i ? 'reportTitle' : 'art-writer', i ? 'Ashton’s Term Two Progress Report' : 'Kaylee’s Writer Award', i ? 'work14' : 'work13');
    set('#hit', i ? 'progress' : 'Writer', i ? 'The word progress brings up Ashton’s Term Two report' : 'Kaylee’s writing challenge story', i ? 'search-report' : 'school', i ? 'Explore · progress' : 'Explore · Writer');
    $('#paperCaption').textContent = i ? '“Progress” found Ashton’s report through the printed title. The description only says “Term Two report from Somerfield Primary.”' : '“Writer” finds Kaylee’s award. The saved description reminds you what she won it for.';
    $('#nextPaper').textContent = i ? 'Back to the award ↺' : 'Find “progress” →';
    keep($('.docProof'), 'center');
  }
  $('#nextPaper').onclick = () => paper(1 - doc);

  // One creation with multiple views vs. multiple imported creations.
  let angle = 1;

  function showAngle(dir) {
    angle = (angle - 1 + dir + 3) % 3 + 1;
    set('#house', 'angle' + angle, 'Still view ' + angle + ' of the same digital house', 'house' + angle, 'One creation · picture ' + angle + ' of 3');
    $('.houseProof').dataset.angle = angle;
    $('#houseNext').textContent = angle === 3 ? 'Back to the first ↺' : angle === 1 ? 'See another angle →' : 'See the last angle →';
    $('#angle').textContent = 'One digital house · Picture ' + angle + ' of 3';
    keep($('.houseProof').closest('article'), 'center');
  }
  $('#houseNext').onclick = () => showAngle(1);
  let waiting = false;
  $('#batchNext').onclick = () => {
    waiting = !waiting;
    $('#fiveProof').classList.toggle('waiting', waiting);
    set('#batch', waiting ? 'review5' : 'batch', waiting ? 'To review · five items waiting' : 'Import from Photos · each photo becomes a keepsake', waiting ? 'review5' : 'batch');
    $('#pending').textContent = waiting ? 'Five waiting. You can review and save each one separately.' : 'Each photo will have its own details to check.';
    $('#batchNext').textContent = waiting ? 'Start again ↺' : 'See what’s waiting →';
    keep($('#fiveProof').closest('article'), 'center');
  };

  // Rewind and the two separate Yearbook examples.
  let year = 0;
  const memories = [['take44', '2026', '5 September 2026 · Kaylee’s robot, still in one piece.', 'Back to March →'], ['mar', '2026', '11 March 2026 · The rooster from the fridge.', 'Jump to 2016 →'], ['take54', '2016', '30 December 2016 · Look what they were building together nearly ten years earlier.', 'Return to 2026 ↺']];
  const moments = bind('[data-jump]', n => remember(n));

  function remember(n) {
    year = n;
    selected(moments, n);
    const [key, date, caption, next] = memories[n];
    $('#yearGhost').lastElementChild.textContent = date.slice(2);
    reveal($('#yearGhost'));
    set('#timeScreen', key, caption);
    if (motion() && $('#timeScreen img').animate) $('#timeScreen img').animate([{
      opacity: .45,
      translate: '0 -7px'
    }, {
      opacity: 1,
      translate: '0 0'
    }], {
      duration: 350,
      easing: 'ease-out'
    });
    $('#timeText').textContent = caption;
    $('#earlier').textContent = next;
    keep($('.rewindDemo'), 'center');
  }
  $('#earlier').onclick = () => remember((year + 1) % 3);
  let leaf = 1;
  const pages = ['Three pieces from Kaylee’s 2026 collection.', 'Her favourite watercolour gets a whole page to itself.', 'The chicken says 2026. The duck says August 2026. Only the dates you know.', 'Three creations, kept in one book. You can reopen it in Past yearbooks.'];

  function turn(dir) {
    leaf = (leaf - 1 + dir + 4) % 4 + 1;
    set('#leaves', 'page-' + leaf, pages[leaf - 1], 'page-' + leaf, 'Kaylee’s Yearbook · page ' + leaf + ' of 4');
    reveal($('#leaves img'), 'book');
    $('#pageStory').textContent = pages[leaf - 1];
    $('#pageNum').textContent = leaf + ' / 4';
    $('#nextPage').textContent = leaf === 4 ? 'Cover ↺' : leaf === 1 ? 'Look inside →' : 'Next →';
    keep($('.bookLook'), 'center');
  }
  $('#prevPage').onclick = () => turn(-1);
  $('#nextPage').onclick = () => turn(1);
  $('#nextPage').textContent = 'Look inside →';
  let period = 0;
  const yearbook = [['alpha', 'oneYear', '7 keepsakes', 'Include 2025 →', '1 January to 5 September 2026, seven keepsakes'], ['beta', 'twoYears', '11 keepsakes', 'See the saved book →', '1 January 2025 to 5 September 2026, eleven keepsakes'], ['past', 'done', 'Saved in Yearbooks', 'Try again ↺', 'Saved PDF for Ashton and Kaylee, January 2025 to September 2026']];
  $('#widen').onclick = () => {
    period = (period + 1) % 3;
    const [k, full, txt, button, caption] = yearbook[period];
    set('#dates', k, caption, full, caption);
    $('#bookTotal').textContent = txt;
    $('#widen').textContent = button;
    $('.bookCount').dataset.period = period;
    reveal($('#bookTotal'), 'swap');
    keep($('.bookCount'), 'center');
  };

  // Show in Files opens the real category folders.
  let files = false;
  $('#folders').onclick = () => {
    files = !files;
    set('#drive', files ? 'list' : 'location', files ? 'The folders in iCloud Drive, opened in Files' : 'Show in Files under Your archive', files ? 'files' : 'location');
    $('#location').textContent = files ? 'Artwork, Certificates, Creations and Yearbooks are ordinary folders. A build like Kaylee’s robot belongs in Creations.' : 'In Settings, look for Show in Files under Your archive.';
    $('#folders').textContent = files ? 'Back to Settings ↺' : 'See the folders →';
    keep($('.filesDemo'), 'center');
  };


  // Paging the website examples leaves every native image unmodified.

  function paging(selector, step) {
    const e = $(selector);
    let x,
      y,
      block = false;
    e.addEventListener('touchstart', ev => {
      if (ev.touches.length === 1) {
        x = ev.touches[0].clientX;
        y = ev.touches[0].clientY;
      } else {
        x = null;
      }
    }, {
      passive: true
    });
    e.addEventListener('touchend', ev => {
      if (x == null || !ev.changedTouches.length) return;
      const dx = ev.changedTouches[0].clientX - x,
        dy = ev.changedTouches[0].clientY - y;
      x = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > 1.7 * Math.abs(dy)) {
        block = true;
        step(dx < 0 ? 1 : -1);
        setTimeout(() => block = false, 450);
      }
    }, {
      passive: true
    });
    e.addEventListener('click', ev => {
      if (block) {
        ev.preventDefault();
        ev.stopPropagation();
        block = false;
      }
    }, true);
    e.addEventListener('keydown', ev => {
      if (['ArrowRight', 'ArrowLeft'].includes(ev.key)) {
        ev.preventDefault();
        step(ev.key === 'ArrowRight' ? 1 : -1);
      }
    });
  }
  paging('#leaves', turn);
  paging('#house', showAngle);
  paging('#timeScreen', dir => remember((year + dir + 3) % 3));
})();
