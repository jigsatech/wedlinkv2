/* ============================================================================
 * JIGSA TECH — Dynamic Invitation Data & PostgreSQL RSVP Bridge
 * Hydrates the 5 GitHub templates (Keraton Jawa, Rumah Bapang Betawi,
 * Pura Senja Bali, Lentera Senja Kyoto, Alabaster Minimalist) with live
 * invitation data from Cloud SQL PostgreSQL while preserving 100% of their
 * native 2.5D multiplane stage animations, SVG art, and Web Audio music.
 * ============================================================================ */
(function (global) {
  'use strict';

  var params = new URLSearchParams(global.location.search || '');
  var slug = (params.get('slug') || '').trim();
  var guestParam = (params.get('to') || params.get('kepada') || '').trim();
  var isThumbnailMode = params.get('thumbnail') === '1';
  var isInspectMode = params.get('inspect') === '1';

  // ==========================================================================
  // GLOBAL AUDIO LIFECYCLE GUARD (Prevents backsound leaks across all built-in
  // templates and uploaded ZIP templates on unmount, tab switch, thumbnail,
  // inspect mode, or when Musik Latar is disabled)
  // ==========================================================================
  var trackedAudioContexts = [];
  var trackedMediaElements = [];
  var pausedMediaByHidden = [];
  var pausedContextsByHidden = [];
  var forceStoppedAudio = false;
  var musicDisabledByConfig = false;

  function recomputeAudioBlocked() {
    var hidden = typeof document !== 'undefined' && Boolean(document.hidden);
    global.__JT_AUDIO_BLOCKED = Boolean(
      isThumbnailMode || isInspectMode || musicDisabledByConfig || forceStoppedAudio || hidden
    );
    return global.__JT_AUDIO_BLOCKED;
  }

  recomputeAudioBlocked();

  function trackMediaElement(el) {
    if (!el || trackedMediaElements.indexOf(el) !== -1) return;
    trackedMediaElements.push(el);
  }

  if (typeof global.HTMLMediaElement === 'function' && global.HTMLMediaElement.prototype) {
    var origMediaPlay = global.HTMLMediaElement.prototype.play;
    if (origMediaPlay && !origMediaPlay.__jtWrapped) {
      var wrappedPlay = function () {
        trackMediaElement(this);
        if (recomputeAudioBlocked()) {
          try {
            this.pause();
            if (isThumbnailMode) this.muted = true;
          } catch (_e) {}
          return Promise.resolve();
        }
        return origMediaPlay.apply(this, arguments);
      };
      wrappedPlay.__jtWrapped = true;
      global.HTMLMediaElement.prototype.play = wrappedPlay;
    }
  }

  function wrapAudioContextCtor(propName) {
    var OrigCtx = global[propName];
    if (typeof OrigCtx !== 'function' || OrigCtx.__jtWrapped) return;
    var WrappedCtx = function () {
      var instance = arguments.length ? new OrigCtx(arguments[0]) : new OrigCtx();
      trackedAudioContexts.push(instance);
      if (recomputeAudioBlocked() && instance && typeof instance.suspend === 'function') {
        try {
          instance.suspend().catch(function () {});
        } catch (_e) {}
      }
      return instance;
    };
    WrappedCtx.prototype = OrigCtx.prototype;
    WrappedCtx.__jtWrapped = true;
    global[propName] = WrappedCtx;
  }
  wrapAudioContextCtor('AudioContext');
  wrapAudioContextCtor('webkitAudioContext');

  function syncMusicButtonsUi(showMusic) {
    var selectors =
      '#music-btn, #music-toggle, #jw-music-btn, #bt-music-btn, #bl-music-btn, #sk-music-btn, #btn-music, [data-nk-music], .music-btn, .music-fab, .dl-music-btn';
    try {
      var btns = document.querySelectorAll(selectors);
      for (var i = 0; i < btns.length; i++) {
        btns[i].style.display = showMusic === false || isThumbnailMode || isInspectMode ? 'none' : '';
      }
    } catch (_e) {}
  }

  function resetMusicButtonsToPaused() {
    var selectors =
      '#music-btn, #music-toggle, #jw-music-btn, #bt-music-btn, #bl-music-btn, #sk-music-btn, #btn-music, [data-nk-music], .music-btn, .music-fab, .dl-music-btn';
    try {
      var btns = document.querySelectorAll(selectors);
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.remove('is-playing');
        if (btns[i].classList.contains('dl-music-btn')) btns[i].classList.add('off');
        btns[i].setAttribute('aria-pressed', 'false');
      }
    } catch (_e) {}
  }

  function stopAllPageAudio(hardStop) {
    if (hardStop) {
      pausedMediaByHidden = [];
      pausedContextsByHidden = [];
    }
    try {
      var domMedia = document.querySelectorAll('audio, video');
      for (var d = 0; d < domMedia.length; d++) {
        trackMediaElement(domMedia[d]);
      }
    } catch (_e) {}

    for (var m = 0; m < trackedMediaElements.length; m++) {
      var media = trackedMediaElements[m];
      if (!media) continue;
      try {
        if (!hardStop && !media.paused && pausedMediaByHidden.indexOf(media) === -1) {
          pausedMediaByHidden.push(media);
        }
        media.pause();
        if (hardStop) {
          media.currentTime = 0;
        }
      } catch (_e2) {}
    }

    for (var c = 0; c < trackedAudioContexts.length; c++) {
      var ctx = trackedAudioContexts[c];
      if (!ctx) continue;
      try {
        if (!hardStop && ctx.state === 'running' && pausedContextsByHidden.indexOf(ctx) === -1) {
          pausedContextsByHidden.push(ctx);
        }
        if (ctx.state === 'running' && typeof ctx.suspend === 'function') {
          ctx.suspend().catch(function () {});
        }
      } catch (_e3) {}
    }

    if (hardStop) {
      if (global.WeddingAudio && typeof global.WeddingAudio.stop === 'function') {
        try {
          global.WeddingAudio.stop();
        } catch (_e4) {}
      }
      resetMusicButtonsToPaused();
    }

    try {
      global.dispatchEvent(
        new CustomEvent('jigsatech:audio-stopped', { detail: { hardStop: Boolean(hardStop) } })
      );
    } catch (_e5) {}
  }

  global.__JT_STOP_ALL_AUDIO = stopAllPageAudio;

  function syncMusicPolicy(invData) {
    var show = !(invData && invData.sectionConfig && invData.sectionConfig.showMusic === false);
    musicDisabledByConfig = !show;
    recomputeAudioBlocked();
    syncMusicButtonsUi(show);
    if (!show || isThumbnailMode || isInspectMode) {
      stopAllPageAudio(true);
    }
  }

  if ((isThumbnailMode || isInspectMode) && typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var els = document.querySelectorAll('audio, video');
      for (var i = 0; i < els.length; i++) {
        els[i].removeAttribute('autoplay');
        els[i].muted = true;
        try {
          els[i].pause();
        } catch (_e) {}
      }
      syncMusicButtonsUi(false);
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        recomputeAudioBlocked();
        stopAllPageAudio(false);
      } else {
        var blocked = recomputeAudioBlocked();
        if (!blocked) {
          var mediaToResume = pausedMediaByHidden.slice();
          var ctxToResume = pausedContextsByHidden.slice();
          pausedMediaByHidden = [];
          pausedContextsByHidden = [];
          ctxToResume.forEach(function (ctx) {
            if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
              ctx.resume().catch(function () {});
            }
          });
          mediaToResume.forEach(function (media) {
            if (media && media.paused) {
              try {
                media.play().catch(function () {});
              } catch (_e) {}
            }
          });
          try {
            global.dispatchEvent(new CustomEvent('jigsatech:audio-resumed'));
          } catch (_e) {}
        }
      }
    });
  }

  function handlePageUnloadStop() {
    forceStoppedAudio = true;
    recomputeAudioBlocked();
    stopAllPageAudio(true);
  }
  global.addEventListener('pagehide', handlePageUnloadStop);
  global.addEventListener('beforeunload', handlePageUnloadStop);

  function getCachedInvitation() {
    if (!slug) return null;
    try {
      if (
        global.parent &&
        global.parent !== global &&
        global.parent.__JIGSA_INVITATION_CACHE__ &&
        global.parent.__JIGSA_INVITATION_CACHE__[slug]
      ) {
        return global.parent.__JIGSA_INVITATION_CACHE__[slug];
      }
    } catch (_err) {
      // Cross-origin fallback ignored
    }
    return null;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    var trimmed = url.trim();
    if (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/')
    ) {
      return trimmed;
    }
    return '';
  }

  function formatIndoDate(dateStr) {
    if (!dateStr) return '';
    var d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    try {
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(d);
    } catch (_e) {
      return dateStr;
    }
  }

  function postRsvpToServer(payload) {
    if (!slug) return Promise.resolve(null);
    return fetch('/api/public/invitations/' + encodeURIComponent(slug) + '/rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.error || 'Gagal menyimpan RSVP.');
          return data.rsvp || null;
        });
      })
      .catch(function () {
        return null;
      });
  }

  var inv = getCachedInvitation();
  var couple = (inv && inv.coupleData) || {};
  var groom = couple.groom || {};
  var bride = couple.bride || {};
  var events = inv && Array.isArray(inv.eventsData) ? inv.eventsData : [];
  var story = inv && Array.isArray(inv.loveStory) ? inv.loveStory : [];
  var gifts = (inv && inv.giftsData) || {};
  var banks = Array.isArray(gifts.banks) ? gifts.banks : [];
  var gallery = inv && Array.isArray(inv.gallery) ? inv.gallery : [];
  var rsvps = inv && Array.isArray(inv.rsvps) ? inv.rsvps : [];

  var groomShort = groom.nickname || 'Mempelai Pria';
  var brideShort = bride.nickname || 'Mempelai Wanita';
  var coupleShort = groomShort + ' & ' + brideShort;
  var activeStage = null;
  var NS = null;
  var p = '';
  var hydrateMinimalistLive = null;
  var hydrateAdventureLive = null;
  var enhanceAdventureModal = null;
  var hydrateEditorialLive = null;
  var hydrateStageLive = null;

  function buildParentSpansHtml(rolePrefix, roleFallback, person) {
    var orderVal = (person && person.childOrder) || roleFallback;
    var fatherVal = (person && person.fatherName) || '';
    var motherVal = (person && person.motherName) || '';
    return (
      '<span data-jt-path="coupleData.' + rolePrefix + '.childOrder">' + escapeHtml(orderVal) + '</span>' +
      ' dari ' +
      '<span data-jt-path="coupleData.' + rolePrefix + '.fatherName">' + escapeHtml(fatherVal) + '</span>' +
      (motherVal ? ' &amp; <span data-jt-path="coupleData.' + rolePrefix + '.motherName">' + escapeHtml(motherVal) + '</span>' : '')
    );
  }

  // ==========================================================================
  // CASE 1: Minimalist Editorial Template (window.INVITATION_CONFIG)
  // ==========================================================================
  if (global.INVITATION_CONFIG) {
    hydrateMinimalistLive = function (mInv) {
      if (!mInv || !global.INVITATION_CONFIG) return;
      var cfg = global.INVITATION_CONFIG;
      var mCouple = mInv.coupleData || {};
      var mGroom = mCouple.groom || {};
      var mBride = mCouple.bride || {};
      var mEvents = Array.isArray(mInv.eventsData) ? mInv.eventsData : [];
      var mStory = Array.isArray(mInv.loveStory) ? mInv.loveStory : [];
      var mGifts = mInv.giftsData || {};
      var mBanks = Array.isArray(mGifts.banks) ? mGifts.banks : [];
      var mGallery = Array.isArray(mInv.gallery) ? mInv.gallery : [];
      var mRsvps = Array.isArray(mInv.rsvps) ? mInv.rsvps : [];
      var mGroomShort = mGroom.nickname || 'Mempelai Pria';
      var mBrideShort = mBride.nickname || 'Mempelai Wanita';
      var mCoupleShort = mBrideShort + ' & ' + mGroomShort;
      var firstEvt = mEvents[0] || {};
      var lastEvt = mEvents[mEvents.length - 1] || firstEvt;
      var groomInit = mGroomShort.charAt(0).toUpperCase();
      var brideInit = mBrideShort.charAt(0).toUpperCase();

      cfg.couple = {
        monogram: groomInit + ' & ' + brideInit,
        heroPhoto: safeUrl(mInv.coverImageUrl) || (cfg.couple && cfg.couple.heroPhoto) || '',
        bride: {
          shortName: mBrideShort,
          fullName: mBride.fullName || mBrideShort,
          parents:
            (mBride.childOrder ? mBride.childOrder + ' dari ' : 'Putri dari ') +
            (mBride.fatherName || '') +
            (mBride.motherName ? ' & ' + mBride.motherName : ''),
          instagram: mBride.instagram
            ? '@' + String(mBride.instagram).replace(/^@/, '')
            : '',
          instagramUrl: mBride.instagram
            ? 'https://instagram.com/' + encodeURIComponent(String(mBride.instagram).replace(/^@/, ''))
            : '#',
          photo: safeUrl(mBride.photoUrl) || (cfg.couple && cfg.couple.bride && cfg.couple.bride.photo) || '',
        },
        groom: {
          shortName: mGroomShort,
          fullName: mGroom.fullName || mGroomShort,
          parents:
            (mGroom.childOrder ? mGroom.childOrder + ' dari ' : 'Putra dari ') +
            (mGroom.fatherName || '') +
            (mGroom.motherName ? ' & ' + mGroom.motherName : ''),
          instagram: mGroom.instagram
            ? '@' + String(mGroom.instagram).replace(/^@/, '')
            : '',
          instagramUrl: mGroom.instagram
            ? 'https://instagram.com/' + encodeURIComponent(String(mGroom.instagram).replace(/^@/, ''))
            : '#',
          photo: safeUrl(mGroom.photoUrl) || (cfg.couple && cfg.couple.groom && cfg.couple.groom.photo) || '',
        },
      };

      if (firstEvt.date) {
        cfg.eventDateISO = firstEvt.date + 'T' + (firstEvt.startTime || '09:00') + ':00+07:00';
      }
      cfg.displayDate = mCouple.weddingDateLabel || formatIndoDate(firstEvt.date) || cfg.displayDate;
      cfg.city = mCouple.city != null ? mCouple.city : cfg.city;

      if (mCouple.openingQuote != null) {
        cfg.quote = {
          text: mCouple.openingQuote ? '\u201C' + mCouple.openingQuote + '\u201D' : '',
          source: mCouple.quoteSource || '',
        };
      }

      if (mEvents.length > 0) {
        cfg.events = mEvents.map(function (evt) {
          return {
            title: evt.title || 'Acara Pernikahan',
            date: formatIndoDate(evt.date) || mCouple.weddingDateLabel || '',
            time:
              (evt.startTime || '09:00') +
              ' \u2013 ' +
              (evt.endTime || '12:00') +
              ' ' +
              (evt.timezone || 'WIB'),
            venue: evt.venueName || '',
            address: evt.address || '',
            dressCode: evt.dressCode || '',
            mapUrl: safeUrl(evt.mapsUrl) || 'https://maps.google.com',
          };
        });
      }

      cfg.calendar = {
        title: 'Pernikahan ' + mCoupleShort,
        location: [firstEvt.venueName, mCouple.city].filter(Boolean).join(', '),
        description:
          'Dengan memohon rahmat Tuhan Yang Maha Esa, kami mengundang Anda menghadiri hari bahagia ' +
          mCoupleShort +
          '.',
        startISO: firstEvt.date
          ? firstEvt.date + 'T' + (firstEvt.startTime || '09:00') + ':00+07:00'
          : cfg.calendar && cfg.calendar.startISO,
        endISO: lastEvt.date
          ? lastEvt.date + 'T' + (lastEvt.endTime || '14:00') + ':00+07:00'
          : cfg.calendar && cfg.calendar.endISO,
      };

      if (mStory.length > 0) {
        cfg.story = mStory.map(function (s) {
          return {
            year: s.year || '',
            title: s.title || '',
            description: s.description || '',
          };
        });
      }

      if (mGallery.length > 0) {
        var baseGal = Array.isArray(cfg.gallery) && cfg.gallery.length ? cfg.gallery : [{ src: '' }];
        cfg.gallery = mGallery.map(function (img, idx) {
          return {
            src: safeUrl(img.imageUrl) || (baseGal[idx % baseGal.length] && baseGal[idx % baseGal.length].src) || '',
            alt: img.caption || 'Foto prewedding ' + mCoupleShort,
            caption: img.caption || '',
            span: idx === 0 ? 'tall' : idx === mGallery.length - 1 ? 'wide' : 'normal',
          };
        });
      }

      cfg.gifts = {
        intro: mGifts.intro != null ? mGifts.intro : (cfg.gifts && cfg.gifts.intro) || '',
        qrisUrl: safeUrl(mGifts.qrisUrl) || '',
        accounts: mBanks.map(function (b) {
          return {
            bank: b.bankName || '',
            number: b.accountNumber || '',
            holder: b.accountHolder || '',
          };
        }),
        shipping: mGifts.physicalAddress || mGifts.recipientName
          ? {
              recipient: mGifts.recipientName || mCoupleShort,
              address: mGifts.physicalAddress || '',
              phone: '',
            }
          : null,
      };

      var mMusicSafe = safeUrl(mInv.musicUrl);
      cfg.audio = {
        src: mMusicSafe && !String(mInv.musicUrl || '').startsWith('preset:') ? mMusicSafe : '',
        label: mInv.musicTitle || 'Latar Musik',
      };

      cfg.initialWishes = mRsvps.map(function (r) {
        var attLabel =
          r.attendance === 'hadir'
            ? 'Hadir'
            : r.attendance === 'tidak_hadir'
              ? 'Berhalangan'
              : 'Masih Ragu';
        return {
          id: r.id,
          name: r.guestName,
          attendance: attLabel,
          guests: r.guestCount || 0,
          message: r.message || 'Mengonfirmasi kehadiran.',
          createdAt: r.createdAt || new Date().toISOString(),
        };
      });

      // Synchronize live DOM when already rendered (covers initial DOMContentLoaded AND preview-update)
      var heroNamesEl = document.getElementById('hero-names');
      if (!heroNamesEl) return;

      document.title = 'The Wedding of ' + mCoupleShort;

      document.querySelectorAll('[data-bind="monogram"]').forEach(function (el) {
        el.textContent = cfg.couple.monogram;
      });
      document.querySelectorAll('[data-bind="coverNames"]').forEach(function (el) {
        if (el.contains(document.activeElement)) return;
        el.setAttribute('data-jt-structured', '1');
        el.innerHTML =
          '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(mBrideShort) + '</span>' +
          ' &amp; ' +
          '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(mGroomShort) + '</span>';
      });
      document.querySelectorAll('[data-bind="displayDate"]').forEach(function (el) {
        if (document.activeElement !== el) {
          el.textContent = cfg.displayDate || '';
        }
        el.setAttribute('data-jt-path', 'coupleData.weddingDateLabel');
      });
      document.querySelectorAll('[data-bind="heroEyebrow"]').forEach(function (el) {
        if (el.contains(document.activeElement)) return;
        el.setAttribute('data-jt-structured', '1');
        el.innerHTML =
          '<span data-jt-path="coupleData.city">' + escapeHtml(cfg.city || '') + '</span>' +
          ' \u00B7 ' +
          '<span data-jt-path="coupleData.weddingDateLabel">' + escapeHtml(cfg.displayDate || '') + '</span>';
      });

      if (!heroNamesEl.contains(document.activeElement)) {
        heroNamesEl.setAttribute('data-jt-structured', '1');
        heroNamesEl.innerHTML =
          '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(mBrideShort) + '</span> ' +
          '<span class="amp">&amp;</span> ' +
          '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(mGroomShort) + '</span>';
      }

      var heroPhotoEl = document.getElementById('hero-photo');
      if (heroPhotoEl) {
        if (cfg.couple.heroPhoto) heroPhotoEl.setAttribute('src', cfg.couple.heroPhoto);
        heroPhotoEl.setAttribute('data-jt-img-path', 'coverImageUrl');
        heroPhotoEl.setAttribute('data-jt-img-label', 'Foto Sampul / Hero');
      }

      var qTextEl = document.getElementById('quote-text');
      var qSrcEl = document.getElementById('quote-source');
      if (qTextEl) {
        if (document.activeElement !== qTextEl) {
          qTextEl.textContent = mCouple.openingQuote ? '\u201C' + mCouple.openingQuote + '\u201D' : '';
        }
        qTextEl.setAttribute('data-jt-path', 'coupleData.openingQuote');
      }
      if (qSrcEl) {
        if (document.activeElement !== qSrcEl) {
          qSrcEl.textContent = mCouple.quoteSource || '';
        }
        qSrcEl.setAttribute('data-jt-path', 'coupleData.quoteSource');
      }

      [
        { prefix: 'bride', data: mBride, full: cfg.couple.bride.fullName, ig: cfg.couple.bride.instagram, igUrl: cfg.couple.bride.instagramUrl, photo: cfg.couple.bride.photo, fallbackOrder: 'Putri' },
        { prefix: 'groom', data: mGroom, full: cfg.couple.groom.fullName, ig: cfg.couple.groom.instagram, igUrl: cfg.couple.groom.instagramUrl, photo: cfg.couple.groom.photo, fallbackOrder: 'Putra' },
      ].forEach(function (item) {
        var ph = document.getElementById(item.prefix + '-photo');
        var fl = document.getElementById(item.prefix + '-fullname');
        var pr = document.getElementById(item.prefix + '-parents');
        var igEl = document.getElementById(item.prefix + '-ig');
        if (ph) {
          if (item.photo) ph.setAttribute('src', item.photo);
          ph.setAttribute('data-jt-img-path', 'coupleData.' + item.prefix + '.photoUrl');
          ph.setAttribute('data-jt-img-label', item.prefix === 'bride' ? 'Foto Mempelai Wanita' : 'Foto Mempelai Pria');
        }
        if (fl) {
          if (document.activeElement !== fl) fl.textContent = item.full;
          fl.setAttribute('data-jt-path', 'coupleData.' + item.prefix + '.fullName');
        }
        if (pr && !pr.contains(document.activeElement)) {
          pr.setAttribute('data-jt-structured', '1');
          pr.innerHTML = buildParentSpansHtml(item.prefix, item.fallbackOrder, item.data);
        }
        if (igEl) {
          igEl.textContent = item.ig;
          igEl.setAttribute('href', item.igUrl || '#');
          igEl.setAttribute('data-jt-path', 'coupleData.' + item.prefix + '.instagram');
          igEl.style.display = item.ig ? '' : 'none';
        }
      });

      var evContainer = document.getElementById('events-grid');
      if (evContainer && !evContainer.contains(document.activeElement)) {
        evContainer.setAttribute('data-jt-structured', '1');
        evContainer.innerHTML = mEvents
          .map(function (ev, idx) {
            var mapHref = safeUrl(ev.mapsUrl) || 'https://maps.google.com';
            return (
              '<article class="event-card reveal is-visible">' +
                '<h3 class="event-title" data-jt-path="eventsData.' + idx + '.title">' + escapeHtml(ev.title || 'Acara Pernikahan') + '</h3>' +
                '<p class="event-detail"><strong>' + escapeHtml(formatIndoDate(ev.date) || cfg.displayDate || '') + '</strong></p>' +
                '<p class="event-detail">' +
                  '<span data-jt-path="eventsData.' + idx + '.startTime">' + escapeHtml(ev.startTime || '09:00') + '</span>' +
                  ' \u2013 ' +
                  '<span data-jt-path="eventsData.' + idx + '.endTime">' + escapeHtml(ev.endTime || '12:00') + '</span> ' +
                  '<span data-jt-path="eventsData.' + idx + '.timezone">' + escapeHtml(ev.timezone || 'WIB') + '</span>' +
                '</p>' +
                '<div class="event-venue" data-jt-path="eventsData.' + idx + '.venueName">' + escapeHtml(ev.venueName || '') + '</div>' +
                '<p class="event-address" data-jt-path="eventsData.' + idx + '.address">' + escapeHtml(ev.address || '') + '</p>' +
                (ev.dressCode
                  ? '<span class="event-dresscode" data-jt-path="eventsData.' + idx + '.dressCode">' + escapeHtml(ev.dressCode) + '</span>'
                  : '') +
                '<a class="btn btn-outline btn-sm" href="' + escapeHtml(mapHref) + '" target="_blank" rel="noopener noreferrer">Buka Google Maps</a>' +
              '</article>'
            );
          })
          .join('');
      }

      var storyContainer = document.getElementById('story-timeline');
      if (storyContainer && !storyContainer.contains(document.activeElement)) {
        storyContainer.setAttribute('data-jt-structured', '1');
        storyContainer.innerHTML = mStory
          .map(function (item, idx) {
            return (
              '<article class="story-item reveal is-visible">' +
                '<span class="story-year" data-jt-path="loveStory.' + idx + '.year">' + escapeHtml(item.year || '') + '</span>' +
                '<h3 class="story-title" data-jt-path="loveStory.' + idx + '.title">' + escapeHtml(item.title || '') + '</h3>' +
                '<p class="story-desc" data-jt-path="loveStory.' + idx + '.description">' + escapeHtml(item.description || '') + '</p>' +
              '</article>'
            );
          })
          .join('');
      }

      var galContainer = document.getElementById('gallery-grid');
      if (galContainer && !galContainer.contains(document.activeElement)) {
        galContainer.setAttribute('data-jt-structured', '1');
        var galSigM = JSON.stringify(cfg.gallery.map(function (g) { return [g.src, g.caption, g.span]; }));
        if (galContainer.__jtSig !== galSigM) {
          galContainer.__jtSig = galSigM;
          galContainer.innerHTML = '';
          cfg.gallery.forEach(function (gItem, idx) {
            var gBtn = document.createElement('button');
            gBtn.type = 'button';
            gBtn.className = 'gallery-card reveal is-visible' + (gItem.span === 'tall' ? ' is-tall' : gItem.span === 'wide' ? ' is-wide' : '');
            gBtn.setAttribute('aria-label', 'Buka foto: ' + (gItem.caption || idx + 1));

            var gImg = document.createElement('img');
            gImg.src = gItem.src;
            gImg.alt = gItem.alt || 'Galeri ' + (idx + 1);
            gImg.setAttribute('data-jt-img-path', 'gallery.' + idx + '.imageUrl');
            gImg.setAttribute('data-jt-img-label', 'Foto Galeri ' + (idx + 1));

            var gCap = document.createElement('span');
            gCap.className = 'gallery-caption';
            gCap.textContent = gItem.caption || '';
            gCap.setAttribute('data-jt-path', 'gallery.' + idx + '.caption');

            gBtn.appendChild(gImg);
            gBtn.appendChild(gCap);
            gBtn.addEventListener('click', function () {
              if (inlineEditEnabled) return;
              var lb = document.getElementById('lightbox');
              var lbImg = document.getElementById('lightbox-img');
              var lbCap = document.getElementById('lightbox-caption');
              if (lb && lbImg && lbCap) {
                lbImg.src = gItem.src;
                lbImg.alt = gItem.alt || '';
                lbCap.textContent = gItem.caption || '';
                lb.hidden = false;
                lb.classList.add('is-open');
              }
            });
            galContainer.appendChild(gBtn);
          });
        }
      }

      var introEl = document.getElementById('gift-intro');
      if (introEl) {
        if (document.activeElement !== introEl) introEl.textContent = cfg.gifts.intro || '';
        introEl.setAttribute('data-jt-path', 'giftsData.intro');
      }
      var giftGrid = document.getElementById('gift-grid');
      if (giftGrid && !giftGrid.contains(document.activeElement)) {
        giftGrid.setAttribute('data-jt-structured', '1');
        giftGrid.innerHTML = mBanks
          .map(function (b, idx) {
            return (
              '<article class="gift-card reveal is-visible">' +
                '<div>' +
                  '<div class="gift-bank" data-jt-path="giftsData.banks.' + idx + '.bankName">' + escapeHtml(b.bankName || 'Bank') + '</div>' +
                  '<p class="gift-number" data-jt-path="giftsData.banks.' + idx + '.accountNumber">' + escapeHtml(b.accountNumber || '') + '</p>' +
                  '<p class="gift-holder">a.n. <span data-jt-path="giftsData.banks.' + idx + '.accountHolder">' + escapeHtml(b.accountHolder || '') + '</span></p>' +
                '</div>' +
                '<button type="button" class="btn btn-outline btn-sm" data-copy="' + escapeHtml(b.accountNumber || '') + '">Salin Nomor Rekening</button>' +
              '</article>'
            );
          })
          .join('');
        giftGrid.querySelectorAll('[data-copy]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var val = btn.getAttribute('data-copy') || '';
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(val).catch(function () {});
            }
          });
        });
      }

      var shipBody = document.getElementById('gift-shipping-body');
      var shipWrap = document.getElementById('gift-shipping');
      if (shipBody && !shipBody.contains(document.activeElement)) {
        shipBody.setAttribute('data-jt-structured', '1');
        if (mGifts.physicalAddress || mGifts.recipientName || inlineEditEnabled) {
          if (shipWrap) shipWrap.style.display = '';
          shipBody.innerHTML =
            '<p><strong>Penerima: <span data-jt-path="giftsData.recipientName">' +
            escapeHtml(mGifts.recipientName || mCoupleShort) +
            '</span></strong></p>' +
            '<p data-jt-path="giftsData.physicalAddress">' +
            escapeHtml(mGifts.physicalAddress || '') +
            '</p>';
        } else if (shipWrap) {
          shipWrap.style.display = 'none';
        }
      }

      // Dynamic QRIS slot inside #gift
      var giftHostM = document.getElementById('gift');
      if (giftHostM) {
        var autoQrisM = document.getElementById('jt-auto-qris');
        var qrisUrlM = safeUrl(mGifts.qrisUrl);
        if (qrisUrlM || inlineEditEnabled) {
          if (!autoQrisM) {
            autoQrisM = document.createElement('div');
            autoQrisM.id = 'jt-auto-qris';
            autoQrisM.style.cssText = 'text-align:center;margin:1.25rem auto;max-width:220px;';
            (giftHostM.querySelector('.container') || giftHostM).appendChild(autoQrisM);
          }
          if (qrisUrlM) {
            autoQrisM.innerHTML =
              '<p style="font-size:12px;opacity:.75;margin-bottom:8px;">Pindai Kode QRIS</p>' +
              '<img src="' + escapeHtml(qrisUrlM) + '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="width:100%;height:auto;border-radius:8px;border:1px solid rgba(0,0,0,.12);">';
          } else {
            autoQrisM.innerHTML =
              '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="padding:18px;border:1.5px dashed rgba(217,119,6,0.75);border-radius:8px;cursor:pointer;font-size:12px;color:#92400e;">Klik untuk Unggah QRIS</div>';
          }
        } else if (autoQrisM && autoQrisM.parentNode) {
          autoQrisM.parentNode.removeChild(autoQrisM);
        }
      }

      // Section visibility toggles
      var sCfgM = mInv.sectionConfig || {};
      var mToggleMap = {
        couple: sCfgM.showCouple,
        story: sCfgM.showLoveStory,
        countdown: sCfgM.showCountdown,
        events: sCfgM.showEvents,
        gallery: sCfgM.showGallery,
        gift: sCfgM.showGifts,
        rsvp: sCfgM.showRsvp,
      };
      Object.keys(mToggleMap).forEach(function (secId) {
        var sec = document.getElementById(secId);
        if (sec) sec.style.display = mToggleMap[secId] === false ? 'none' : '';
      });
      var mMusicBtn = document.getElementById('music-toggle');
      if (mMusicBtn) mMusicBtn.style.display = sCfgM.showMusic === false ? 'none' : '';
      syncMusicPolicy(mInv);
      try {
        global.dispatchEvent(new CustomEvent('jigsatech:music-config-changed', { detail: mInv }));
      } catch (_e) {}
    };

    if (inv) {
      hydrateMinimalistLive(inv);
    }

    // Clear stale localStorage wishes so real PostgreSQL wishes render cleanly
    try {
      global.localStorage.removeItem('undangan_minimalist_wishes_v1');
    } catch (_e) {}

    // Persist minimalist RSVP form submissions directly to PostgreSQL
    document.addEventListener('DOMContentLoaded', function () {
      var form = document.getElementById('rsvp-form');
      if (!form) return;
      form.addEventListener(
        'submit',
        function () {
          var nameInput = form.querySelector('#rsvp-name');
          var messageInput = form.querySelector('#rsvp-message');
          var guestsSelect = form.querySelector('#rsvp-guests');
          var checkedAttendance = form.querySelector('input[name="attendance"]:checked');
          var name = nameInput ? nameInput.value.trim() : '';
          var message = messageInput ? messageInput.value.trim() : '';
          var attVal = checkedAttendance ? checkedAttendance.value : 'Hadir';
          if (!name || !message) return;

          var mappedAtt =
            attVal === 'Berhalangan'
              ? 'tidak_hadir'
              : attVal === 'Hadir'
                ? 'hadir'
                : 'ragu';
          var guestCount =
            mappedAtt === 'tidak_hadir'
              ? 0
              : guestsSelect
                ? Number(guestsSelect.value) || 1
                : 1;

          postRsvpToServer({
            guestName: name,
            attendance: mappedAtt,
            guestCount: guestCount,
            message: message,
          });
        },
        true
      );
    });
  }

  // ==========================================================================
  // CASE 1B: Playable 2.5D Adventure World Templates (window.WEDDING_CONFIG)
  // Harvest Moon (Lembah Mineral), Minecraft (Cherry Grove), Lembah Senja 1 & 2
  // ==========================================================================
  if (global.WEDDING_CONFIG) {
    enhanceAdventureModal = function () {
      var modalBody = document.getElementById('modal-body');
      if (!modalBody) return;
      var curInv = activeBridgeInvitation || inv || {};
      var curGifts = curInv.giftsData || {};
      var curQris = safeUrl(curGifts.qrisUrl) || (global.WEDDING_CONFIG && global.WEDDING_CONFIG.gifts && safeUrl(global.WEDDING_CONFIG.gifts.qrisUrl)) || '';

      // 1. Upgrade #qris-card SVG placeholder -> real QRIS <img> when uploaded, and make QRIS directly clickable in Edit Mode
      var qrisCard = document.getElementById('qris-card');
      if (qrisCard) {
        if (inlineEditEnabled && !qrisCard.dataset.jtAutoShown) {
          qrisCard.classList.remove('hm-hidden', 'mc-hidden', 'ls-hidden');
          qrisCard.dataset.jtAutoShown = '1';
        }
        var existingQImg = qrisCard.querySelector('img[data-jt-qris-img]');
        var existingSvg = qrisCard.querySelector('svg');
        if (curQris) {
          if (existingSvg && existingSvg.parentNode) {
            var newImg = document.createElement('img');
            newImg.src = curQris;
            newImg.alt = 'Kode QRIS';
            newImg.setAttribute('data-jt-qris-img', '1');
            newImg.setAttribute('data-jt-img-path', 'giftsData.qrisUrl');
            newImg.setAttribute('data-jt-img-label', 'Gambar QRIS');
            newImg.style.cssText = 'max-width:168px;width:100%;height:auto;border-radius:10px;display:block;margin:0 auto 8px;border:1px solid rgba(0,0,0,0.12);';
            existingSvg.parentNode.replaceChild(newImg, existingSvg);
          } else if (existingQImg) {
            if (existingQImg.getAttribute('src') !== curQris) existingQImg.setAttribute('src', curQris);
            existingQImg.setAttribute('data-jt-img-path', 'giftsData.qrisUrl');
            existingQImg.setAttribute('data-jt-img-label', 'Gambar QRIS');
          }
        } else if (existingSvg) {
          existingSvg.setAttribute('data-jt-img-path', 'giftsData.qrisUrl');
          existingSvg.setAttribute('data-jt-img-label', 'Unggah Gambar QRIS');
          existingSvg.style.cursor = 'pointer';
        }
      }

      // 2. Stamp direct data-jt-path / data-jt-img-path AND live-sync open Adventure modal contents
      var wcfgLive = global.WEDDING_CONFIG || {};
      var wCouple = wcfgLive.couple || {};
      var wBride = wCouple.bride || {};
      var wGroom = wCouple.groom || {};
      var wQuote = wcfgLive.quote || {};
      var wEvents = Array.isArray(wcfgLive.events) ? wcfgLive.events : [];
      var wStory = Array.isArray(wcfgLive.story) ? wcfgLive.story : [];
      var wGallery = Array.isArray(wcfgLive.gallery) ? wcfgLive.gallery : [];
      var wGifts = wcfgLive.gifts || {};
      var wAccounts = Array.isArray(wGifts.accounts) ? wGifts.accounts : [];
      var wShipping = wGifts.shipping || {};

      var activeModalTitle = modalBody.querySelector('[class*="-modal-title"]');
      var activeModalSub = modalBody.querySelector('[class*="-modal-sub"]');
      if (document.getElementById('cd-d')) {
        // Greeting modal open
        if (activeModalTitle && wCouple.shortName) activeModalTitle.textContent = wCouple.shortName;
        if (activeModalSub && wCouple.dateFull != null) activeModalSub.textContent = wCouple.dateFull;
      } else if (document.getElementById('wishes-feed')) {
        // Couple & wishes modal open
        if (activeModalTitle && wCouple.shortName) activeModalTitle.textContent = wCouple.shortName;
      }

      modalBody.querySelectorAll('[class*="-profile-name"]').forEach(function (el, idx) {
        var nextName = idx === 0 ? wBride.name : wGroom.name;
        if (nextName != null && document.activeElement !== el) el.textContent = nextName;
        el.setAttribute('data-jt-path', idx === 0 ? 'coupleData.bride.fullName' : 'coupleData.groom.fullName');
      });
      modalBody.querySelectorAll('[class*="-profile-parents"]').forEach(function (el, idx) {
        var nextParents = idx === 0 ? wBride.parents : wGroom.parents;
        if (nextParents != null && document.activeElement !== el) el.textContent = nextParents;
      });
      modalBody.querySelectorAll('[class*="-ig-chip"]').forEach(function (el, idx) {
        var nextIg = idx === 0 ? wBride.instagram : wGroom.instagram;
        if (nextIg != null && document.activeElement !== el) el.textContent = nextIg;
        el.setAttribute('data-jt-path', idx === 0 ? 'coupleData.bride.instagram' : 'coupleData.groom.instagram');
      });
      modalBody.querySelectorAll('[class*="-story-card"]').forEach(function (card, idx) {
        var sItem = wStory[idx];
        var ch = card.querySelector('[class*="-story-chapter"]');
        var h4 = card.querySelector('h4');
        var pEl = card.querySelector('p');
        var sImg = card.querySelector('img');
        if (sItem) {
          if (ch && document.activeElement !== ch) ch.textContent = sItem.chapter || '';
          if (h4 && document.activeElement !== h4) h4.textContent = sItem.title || '';
          if (pEl && document.activeElement !== pEl) pEl.textContent = sItem.text || '';
          if (sImg && sItem.image && sImg.getAttribute('src') !== sItem.image) sImg.setAttribute('src', sItem.image);
        }
        if (ch) ch.setAttribute('data-jt-path', 'loveStory.' + idx + '.year');
        if (h4) h4.setAttribute('data-jt-path', 'loveStory.' + idx + '.title');
        if (pEl) pEl.setAttribute('data-jt-path', 'loveStory.' + idx + '.description');
      });
      modalBody.querySelectorAll('[data-gal-idx] img').forEach(function (img) {
        var gi = img.closest('[data-gal-idx]').getAttribute('data-gal-idx');
        if (gi != null) {
          var gItem = wGallery[Number(gi)];
          if (gItem && gItem.image && img.getAttribute('src') !== gItem.image) {
            img.setAttribute('src', gItem.image);
          }
          if (gItem && gItem.caption) img.setAttribute('alt', gItem.caption);
          img.setAttribute('data-jt-img-path', 'gallery.' + gi + '.imageUrl');
          img.setAttribute('data-jt-img-label', 'Foto Galeri ' + (Number(gi) + 1));
        }
      });
      modalBody.querySelectorAll('[class*="-event-title"]').forEach(function (el, idx) {
        var evItem = wEvents[idx];
        if (evItem) {
          if (document.activeElement !== el) el.textContent = evItem.title || '';
          var box = el.parentElement;
          if (box) {
            var metas = box.querySelectorAll('[class*="-event-meta"]');
            if (metas[0] && document.activeElement !== metas[0]) metas[0].textContent = evItem.date || '';
            if (metas[1] && document.activeElement !== metas[1]) {
              metas[1].innerHTML = '<strong>' + escapeHtml(evItem.time || '') + '</strong>';
            }
            var addrEl = box.querySelector('[class*="-event-addr"]');
            if (addrEl && document.activeElement !== addrEl) {
              addrEl.innerHTML = escapeHtml(evItem.place || '') + '<br/>' + escapeHtml(evItem.address || '');
            }
          }
        }
        el.setAttribute('data-jt-path', 'eventsData.' + idx + '.title');
      });
      modalBody.querySelectorAll('[class*="-bank-name"]').forEach(function (el, idx) {
        var acc = wAccounts[idx];
        if (acc && document.activeElement !== el) el.textContent = acc.bank || '';
        el.setAttribute('data-jt-path', 'giftsData.banks.' + idx + '.bankName');
      });
      modalBody.querySelectorAll('[class*="-bank-num"]').forEach(function (el, idx) {
        var acc = wAccounts[idx];
        if (acc && document.activeElement !== el) el.textContent = acc.number || '';
        el.setAttribute('data-jt-path', 'giftsData.banks.' + idx + '.accountNumber');
      });
      modalBody.querySelectorAll('[class*="-bank-holder"]').forEach(function (el, idx) {
        var acc = wAccounts[idx];
        if (acc && document.activeElement !== el) el.textContent = acc.holder || '';
      });
      modalBody.querySelectorAll('[class*="-quote-text"]').forEach(function (el) {
        if (wQuote.translation != null && document.activeElement !== el) el.textContent = wQuote.translation;
        el.setAttribute('data-jt-path', 'coupleData.openingQuote');
      });
      modalBody.querySelectorAll('[class*="-quote-src"]').forEach(function (el) {
        if (wQuote.source != null && document.activeElement !== el) {
          el.textContent = wQuote.source ? '\u2014 ' + wQuote.source + ' \u2014' : '';
        }
        el.setAttribute('data-jt-path', 'coupleData.quoteSource');
      });
      var giftSub = modalBody.querySelector('#gpane-transfer') && modalBody.querySelector('[class*="-modal-sub"]');
      if (giftSub) {
        if (wGifts.note != null && document.activeElement !== giftSub) giftSub.textContent = wGifts.note;
        giftSub.setAttribute('data-jt-path', 'giftsData.intro');
      }
      var kadoPane = document.getElementById('gpane-kado');
      if (kadoPane) {
        var kDivs = kadoPane.querySelectorAll('div > div');
        if (kDivs[0]) {
          if (wShipping.recipient != null && document.activeElement !== kDivs[0]) {
            kDivs[0].textContent = wShipping.recipient;
          }
          kDivs[0].setAttribute('data-jt-path', 'giftsData.recipientName');
        }
        var kAddr = kadoPane.querySelector('p:last-of-type');
        if (kAddr) {
          if (wShipping.address != null && document.activeElement !== kAddr) {
            kAddr.textContent = wShipping.address;
          }
          kAddr.setAttribute('data-jt-path', 'giftsData.physicalAddress');
        }
      }
    };

    hydrateAdventureLive = function (aInv) {
      if (!aInv || !global.WEDDING_CONFIG) return;
      var wcfg = global.WEDDING_CONFIG;
      var aCouple = aInv.coupleData || {};
      var aGroom = aCouple.groom || {};
      var aBride = aCouple.bride || {};
      var aEvents = Array.isArray(aInv.eventsData) ? aInv.eventsData : [];
      var aStory = Array.isArray(aInv.loveStory) ? aInv.loveStory : [];
      var aGifts = aInv.giftsData || {};
      var aBanks = Array.isArray(aGifts.banks) ? aGifts.banks : [];
      var aGallery = Array.isArray(aInv.gallery) ? aInv.gallery : [];
      var aRsvps = Array.isArray(aInv.rsvps) ? aInv.rsvps : [];
      var aGroomShort = aGroom.nickname || 'Mempelai Pria';
      var aBrideShort = aBride.nickname || 'Mempelai Wanita';
      var aCoupleShort = aGroomShort + ' & ' + aBrideShort;
      var firstW = aEvents[0] || {};
      var lastW = aEvents[aEvents.length - 1] || firstW;
      var gInit = aGroomShort.charAt(0).toUpperCase();
      var bInit = aBrideShort.charAt(0).toUpperCase();

      var compactDate = wcfg.couple && wcfg.couple.dateDisplay ? wcfg.couple.dateDisplay : '';
      if (aCouple.weddingDateLabel) {
        compactDate = aCouple.weddingDateLabel;
      } else if (firstW.date && /^\d{4}-\d{2}-\d{2}$/.test(firstW.date)) {
        var parts = firstW.date.split('-');
        compactDate = parts[2] + ' \u00B7 ' + parts[1] + ' \u00B7 ' + parts[0].slice(2);
      }

      wcfg.couple = Object.assign({}, wcfg.couple, {
        shortName: aCoupleShort,
        initials: gInit + ' & ' + bInit,
        dateDisplay: compactDate || (wcfg.couple && wcfg.couple.dateDisplay) || '',
        dateFull:
          aCouple.weddingDateLabel ||
          formatIndoDate(firstW.date) ||
          (wcfg.couple && wcfg.couple.dateFull) ||
          '',
        eventIsoDate: firstW.date
          ? firstW.date + 'T' + (firstW.startTime || '08:30') + ':00+07:00'
          : wcfg.couple && wcfg.couple.eventIsoDate,
        bride: Object.assign({}, wcfg.couple && wcfg.couple.bride, {
          name: aBride.fullName || aBrideShort,
          parents:
            (aBride.childOrder ? aBride.childOrder + ' dari ' : 'Putri dari ') +
            [aBride.fatherName, aBride.motherName].filter(Boolean).join(' & '),
          instagram: aBride.instagram
            ? '@' + String(aBride.instagram).replace(/^@/, '')
            : (wcfg.couple && wcfg.couple.bride && wcfg.couple.bride.instagram) || '',
        }),
        groom: Object.assign({}, wcfg.couple && wcfg.couple.groom, {
          name: aGroom.fullName || aGroomShort,
          parents:
            (aGroom.childOrder ? aGroom.childOrder + ' dari ' : 'Putra dari ') +
            [aGroom.fatherName, aGroom.motherName].filter(Boolean).join(' & '),
          instagram: aGroom.instagram
            ? '@' + String(aGroom.instagram).replace(/^@/, '')
            : (wcfg.couple && wcfg.couple.groom && wcfg.couple.groom.instagram) || '',
        }),
      });

      if (aCouple.openingQuote != null) {
        wcfg.quote = Object.assign({}, wcfg.quote, {
          translation: aCouple.openingQuote ? '\u201C' + aCouple.openingQuote + '\u201D' : '',
          source: aCouple.quoteSource != null ? aCouple.quoteSource : (wcfg.quote && wcfg.quote.source) || '',
        });
      }

      if (aEvents.length > 0) {
        wcfg.events = aEvents.map(function (evt) {
          return {
            title: evt.title || 'Acara Pernikahan',
            date: formatIndoDate(evt.date) || aCouple.weddingDateLabel || '',
            time:
              (evt.startTime || '08:30') +
              ' \u2013 ' +
              (evt.endTime || '12:00') +
              ' ' +
              (evt.timezone || 'WIB'),
            place: evt.venueName || '',
            address: evt.address || '',
            mapsUrl: safeUrl(evt.mapsUrl) || 'https://maps.google.com',
          };
        });

        var dateCompactUtc = firstW.date ? firstW.date.replace(/-/g, '') : '20270214';
        var startCompact = (firstW.startTime || '08:30').replace(/:/g, '') + '00';
        var endCompact = (lastW.endTime || '14:30').replace(/:/g, '') + '00';
        wcfg.venue = Object.assign({}, wcfg.venue, {
          name: [firstW.venueName, aCouple.city].filter(Boolean).join(', ') || (wcfg.venue && wcfg.venue.name),
          address: firstW.address != null ? firstW.address : (wcfg.venue && wcfg.venue.address) || '',
          mapsUrl: safeUrl(firstW.mapsUrl) || (wcfg.venue && wcfg.venue.mapsUrl) || 'https://maps.google.com',
          calendarTitle: 'Pernikahan ' + aCoupleShort,
          calendarStartUtc: dateCompactUtc + 'T' + startCompact,
          calendarEndUtc: dateCompactUtc + 'T' + endCompact,
          calendarDetails:
            'Akad Nikah & Resepsi Pernikahan ' +
            (aGroom.fullName || aGroomShort) +
            ' & ' +
            (aBride.fullName || aBrideShort) +
            '.',
        });
      }

      if (aStory.length > 0 && Array.isArray(wcfg.story)) {
        var origStoryImgs = wcfg.story.map(function (s) {
          return s.image;
        });
        wcfg.story = aStory.map(function (s, idx) {
          return {
            chapter: s.year || 'Babak ' + (idx + 1),
            title: s.title || '',
            image: safeUrl(s.photoUrl) || origStoryImgs[idx % Math.max(1, origStoryImgs.length)] || 'assets/story-1.webp',
            text: s.description || '',
          };
        });
      }

      if (aGallery.length > 0) {
        var origGal = Array.isArray(wcfg.gallery) && wcfg.gallery.length ? wcfg.gallery : [{ image: '' }];
        wcfg.gallery = aGallery.map(function (img, idx) {
          return {
            image: safeUrl(img.imageUrl) || (origGal[idx % origGal.length] && origGal[idx % origGal.length].image) || '',
            caption: img.caption || 'Momen ' + aCoupleShort,
          };
        });
      }

      wcfg.gifts = Object.assign({}, wcfg.gifts, {
        intro: aGifts.intro != null ? aGifts.intro : (wcfg.gifts && wcfg.gifts.intro) || '',
        note: aGifts.intro != null ? aGifts.intro : (wcfg.gifts && wcfg.gifts.note) || '',
        qrisUrl: safeUrl(aGifts.qrisUrl) || '',
        accounts: aBanks.map(function (b) {
          return {
            bank: b.bankName || '',
            number: b.accountNumber || '',
            holder: b.accountHolder ? 'a.n. ' + b.accountHolder : '',
          };
        }),
        qrisLabel: aCoupleShort + ' Wedding',
        shipping: aGifts.physicalAddress || aGifts.recipientName
          ? {
              recipient: aGifts.recipientName || aCoupleShort,
              phone: '',
              address: aGifts.physicalAddress || '',
            }
          : wcfg.gifts && wcfg.gifts.shipping,
      });

      if (aRsvps.length > 0) {
        wcfg.initialWishes = aRsvps
          .filter(function (r) {
            return r && r.guestName;
          })
          .map(function (r) {
            return {
              name: r.guestName,
              city:
                r.attendance === 'hadir'
                  ? 'Hadir \u00B7 ' + (r.guestCount || 1) + ' Tamu'
                  : r.attendance === 'tidak_hadir'
                    ? 'Berhalangan'
                    : 'Tamu Undangan',
              message: r.message || 'Mengonfirmasi kehadiran dan mendoakan yang terbaik.',
            };
          });
      }

      var rawAdvMusic = safeUrl(aInv.musicUrl);
      var nextAdvMusic = rawAdvMusic && !String(aInv.musicUrl || '').startsWith('preset:') ? rawAdvMusic : '';
      var advMusicChanged = (wcfg.musicUrl || '') !== nextAdvMusic;
      wcfg.musicUrl = nextAdvMusic;
      if (
        advMusicChanged &&
        global.WeddingAudio &&
        typeof global.WeddingAudio.isPlaying === 'function' &&
        global.WeddingAudio.isPlaying()
      ) {
        global.WeddingAudio.stop();
        if (!recomputeAudioBlocked()) {
          global.WeddingAudio.start();
        }
      }
      var advMusicBtn = document.getElementById('btn-music');
      if (advMusicBtn) {
        advMusicBtn.style.display =
          aInv.sectionConfig && aInv.sectionConfig.showMusic === false ? 'none' : '';
      }
      syncMusicPolicy(aInv);

      document.title = 'The Wedding of ' + aCoupleShort;

      // Sync cover & HUD DOM live (app.js only sets these once at load)
      var cc = document.getElementById('cover-couple');
      if (cc && !cc.contains(document.activeElement)) {
        cc.setAttribute('data-jt-structured', '1');
        cc.innerHTML =
          '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(aGroomShort) + '</span>' +
          ' &amp; ' +
          '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(aBrideShort) + '</span>';
      }
      var hc = document.getElementById('hud-couple');
      if (hc && !hc.contains(document.activeElement)) {
        hc.setAttribute('data-jt-structured', '1');
        hc.innerHTML =
          '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(aGroomShort) + '</span>' +
          ' &amp; ' +
          '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(aBrideShort) + '</span>';
      }
      var cd = document.getElementById('cover-date');
      if (cd) {
        if (document.activeElement !== cd) cd.textContent = wcfg.couple.dateDisplay || '';
        cd.setAttribute('data-jt-path', 'coupleData.weddingDateLabel');
      }
      var hd = document.getElementById('hud-date');
      if (hd) {
        if (document.activeElement !== hd) hd.textContent = wcfg.couple.dateDisplay || '';
        hd.setAttribute('data-jt-path', 'coupleData.weddingDateLabel');
      }

      if (guestParam) {
        var cGuest = document.getElementById('cover-guest-name');
        if (cGuest && document.activeElement !== cGuest) cGuest.textContent = guestParam;
      }

      enhanceAdventureModal();
    };

    if (inv) {
      hydrateAdventureLive(inv);
    }
    try {
      global.localStorage.removeItem('hm_mineral_wishes_v1');
      global.localStorage.removeItem('mc_cherry_wishes_v1');
      global.localStorage.removeItem('lembah_senja_wishes_v1');
    } catch (_e) {}

    // Capture dynamic modal #rsvp-form and #wish-form submissions and persist to PostgreSQL
    document.addEventListener(
      'submit',
      function (e) {
        var form = e.target;
        if (!form || !form.id) return;

        if (form.id === 'rsvp-form') {
          var rName = document.getElementById('rsvp-name');
          var rCount = document.getElementById('rsvp-count');
          var rNote = document.getElementById('rsvp-note');
          var rChecked = form.querySelector('input[name="rsvp-status"]:checked');
          var nameVal = rName ? rName.value.trim() : '';
          if (!nameVal) return;
          var rawStatus = rChecked ? String(rChecked.value).toLowerCase() : 'hadir';
          var mappedAtt = rawStatus.includes('berhalangan') || rawStatus.includes('tidak')
            ? 'tidak_hadir'
            : rawStatus.includes('ragu')
              ? 'ragu'
              : 'hadir';
          var guestCount = mappedAtt === 'tidak_hadir' ? 0 : Math.max(1, Number(rCount ? rCount.value : 1) || 1);
          var noteVal = rNote ? rNote.value.trim() : '';

          postRsvpToServer({
            guestName: nameVal,
            attendance: mappedAtt,
            guestCount: guestCount,
            message: noteVal,
          });
        } else if (form.id === 'wish-form') {
          var wName = document.getElementById('wish-name');
          var wMsg = document.getElementById('wish-msg');
          var wn = wName ? wName.value.trim() : '';
          var wm = wMsg ? wMsg.value.trim() : '';
          if (!wn || !wm) return;

          postRsvpToServer({
            guestName: wn,
            attendance: 'hadir',
            guestCount: 1,
            message: wm,
          });
        }
      },
      true
    );
  }

  // ==========================================================================
  // CASE 1C: Editorial HTML Templates (template-blush & template-violet)
  // Hydrates DOM & localStorage wishes synchronously before main.js executes
  // ==========================================================================
  var tplKind = document.body && document.body.getAttribute('data-jigsatech-template');
  if (tplKind === 'template-blush' || tplKind === 'template-violet') {
    hydrateEditorialLive = function (edInv) {
      if (!edInv) return;
      var edCouple = edInv.coupleData || {};
      var edGroom = edCouple.groom || {};
      var edBride = edCouple.bride || {};
      var edEvents = Array.isArray(edInv.eventsData) ? edInv.eventsData : [];
      var edStory = Array.isArray(edInv.loveStory) ? edInv.loveStory : [];
      var edGifts = edInv.giftsData || {};
      var edBanks = Array.isArray(edGifts.banks) ? edGifts.banks : [];
      var edGallery = Array.isArray(edInv.gallery) ? edInv.gallery : [];
      var edRsvps = Array.isArray(edInv.rsvps) ? edInv.rsvps : [];
      var edGroomShort = edGroom.nickname || 'Mempelai Pria';
      var edBrideShort = edBride.nickname || 'Mempelai Wanita';
      var edCoupleShort = edGroomShort + ' & ' + edBrideShort;

      var firstE = edEvents[0] || {};
      var coupleDisplayDate = edCouple.weddingDateLabel || formatIndoDate(firstE.date) || '';
      var groomInitC = edGroomShort.charAt(0).toUpperCase();
      var brideInitC = edBrideShort.charAt(0).toUpperCase();
      var isBlush = tplKind === 'template-blush';

      document.title = isBlush
        ? edCoupleShort + ' \u2014 Editorial Wedding Invitation'
        : 'Undangan Pernikahan \u2014 ' + edCoupleShort;

      if (guestParam) {
        var gEl = document.getElementById('guest-name');
        if (gEl) gEl.textContent = guestParam;
      }

      var titleNodes = document.querySelectorAll(isBlush ? '.editorial-title' : '.script-title');
      titleNodes.forEach(function (el) {
        if (el.contains(document.activeElement)) return;
        el.setAttribute('data-jt-structured', '1');
        el.innerHTML = isBlush
          ? '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(edBrideShort) + '</span> <em>&amp;</em> <span data-jt-path="coupleData.groom.nickname">' + escapeHtml(edGroomShort) + '</span>'
          : '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(edBrideShort) + '</span> &amp; <span data-jt-path="coupleData.groom.nickname">' + escapeHtml(edGroomShort) + '</span>';
      });

      var monoSvgText = document.querySelector(
        isBlush ? '.hero-editorial__art svg text' : '.arch-art svg text'
      );
      if (monoSvgText) {
        monoSvgText.textContent = brideInitC + ' & ' + groomInitC;
      }

      var sectionCfg = edInv.sectionConfig || {};
      var coverPhotoUrl = safeUrl(edInv.coverImageUrl);
      var bridePhotoUrl = safeUrl(edBride.photoUrl);
      var groomPhotoUrl = safeUrl(edGroom.photoUrl);
      var qrisPhotoUrl = safeUrl(edGifts.qrisUrl);
      var liveUrl = safeUrl(edCouple.liveStreamUrl);
      var igFilter = safeUrl(edCouple.igFilterUrl);

      if (isBlush) {
        var coverPill = document.querySelector('#cover-gate .chapter-pill');
        if (coverPill) {
          coverPill.setAttribute('data-jt-path', 'coupleData.greetingText');
          if (document.activeElement !== coverPill && (edCouple.greetingText || coupleDisplayDate)) {
            coverPill.textContent = edCouple.greetingText || ('Edisi Pernikahan \u00B7 ' + coupleDisplayDate);
          }
        }
        var coverSubB = document.querySelector('#cover-gate .cover-gate__sub');
        if (coverSubB) {
          coverSubB.setAttribute('data-jt-path', 'coupleData.heroSubtitle');
          if (document.activeElement !== coverSubB && edCouple.heroSubtitle != null) coverSubB.textContent = edCouple.heroSubtitle;
        }
        var heroLeadB = document.querySelector('#opening .lead-copy');
        if (heroLeadB) {
          heroLeadB.setAttribute('data-jt-path', 'coupleData.heroSubtitle');
          if (document.activeElement !== heroLeadB && edCouple.heroSubtitle != null) heroLeadB.textContent = edCouple.heroSubtitle;
        }

        var bHeroArt = document.querySelector('.hero-editorial__art');
        if (bHeroArt) {
          if (coverPhotoUrl) {
            bHeroArt.innerHTML =
              '<img src="' +
              escapeHtml(coverPhotoUrl) +
              '" alt="' +
              escapeHtml(edCoupleShort) +
              '" data-jt-img-path="coverImageUrl" data-jt-img-label="Foto Sampul / Hero" style="width:100%;max-width:320px;aspect-ratio:320/380;object-fit:cover;border-radius:160px;display:block;margin:0 auto;border:2px solid rgba(232,168,190,0.45);" />';
          } else {
            bHeroArt.setAttribute('data-jt-img-path', 'coverImageUrl');
            bHeroArt.setAttribute('data-jt-img-label', 'Unggah Foto Sampul / Hero');
          }
        }

        var heroMeta = document.querySelector('.hero-meta');
        if (heroMeta && !heroMeta.contains(document.activeElement)) {
          heroMeta.setAttribute('data-jt-structured', '1');
          heroMeta.innerHTML =
            '<span data-jt-path="coupleData.weddingDateLabel">' + escapeHtml(coupleDisplayDate) + '</span>' +
            '<span>\u00B7</span>' +
            '<span data-jt-path="coupleData.city">' + escapeHtml(edCouple.city || '') + '</span>';
        }
        var qTextB = document.querySelector('#quote .editorial-quote p');
        var qSrcB = document.querySelector('#quote .editorial-quote footer');
        if (qTextB) {
          qTextB.setAttribute('data-jt-path', 'coupleData.openingQuote');
          if (document.activeElement !== qTextB && edCouple.openingQuote != null) {
            qTextB.textContent = edCouple.openingQuote ? '\u201C' + edCouple.openingQuote + '\u201D' : '';
          }
        }
        if (qSrcB) {
          qSrcB.setAttribute('data-jt-path', 'coupleData.quoteSource');
          if (document.activeElement !== qSrcB && edCouple.quoteSource != null) {
            qSrcB.textContent = edCouple.quoteSource || '';
          }
        }

        var bCards = document.querySelectorAll('#couple .profile-card');
        [edBride, edGroom].forEach(function (person, idx) {
          var card = bCards[idx];
          if (!card) return;
          var roleKey = idx === 0 ? 'bride' : 'groom';
          var pPhoto = idx === 0 ? bridePhotoUrl : groomPhotoUrl;
          var avBox = card.querySelector('.jt-profile-photo') || card.querySelector('.avatar-pill, svg');
          if (pPhoto) {
            var existingAv = card.querySelector('.jt-profile-photo');
            if (!existingAv) {
              existingAv = document.createElement('img');
              existingAv.className = 'jt-profile-photo';
              existingAv.style.cssText =
                'width:112px;height:112px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 14px;border:2px solid rgba(142,36,72,0.22);';
              card.insertBefore(existingAv, card.firstChild);
            }
            existingAv.src = pPhoto;
            existingAv.alt = person.fullName || (idx === 0 ? edBrideShort : edGroomShort);
            existingAv.setAttribute('data-jt-img-path', 'coupleData.' + roleKey + '.photoUrl');
            existingAv.setAttribute('data-jt-img-label', idx === 0 ? 'Foto Mempelai Wanita' : 'Foto Mempelai Pria');
          } else if (avBox) {
            avBox.setAttribute('data-jt-img-path', 'coupleData.' + roleKey + '.photoUrl');
            avBox.setAttribute('data-jt-img-label', idx === 0 ? 'Unggah Foto Mempelai Wanita' : 'Unggah Foto Mempelai Pria');
          }
          var h3 = card.querySelector('h3');
          var parentsEl = card.querySelector('.profile-card__parents');
          var igEl = card.querySelector('.link-chip');
          if (h3) {
            if (document.activeElement !== h3) h3.textContent = person.fullName || (idx === 0 ? edBrideShort : edGroomShort);
            h3.setAttribute('data-jt-path', 'coupleData.' + roleKey + '.fullName');
          }
          if (parentsEl && !parentsEl.contains(document.activeElement)) {
            parentsEl.setAttribute('data-jt-structured', '1');
            var roleLine = person.childOrder || (idx === 0 ? 'Putri dari' : 'Putra dari');
            parentsEl.innerHTML =
              '<span data-jt-path="coupleData.' + roleKey + '.childOrder">' + escapeHtml(roleLine) + '</span><br/>' +
              '<span data-jt-path="coupleData.' + roleKey + '.fatherName">' + escapeHtml(person.fatherName || '') + '</span>' +
              (person.motherName ? ' &amp; <span data-jt-path="coupleData.' + roleKey + '.motherName">' + escapeHtml(person.motherName) + '</span>' : '');
          }
          if (igEl) {
            igEl.setAttribute('data-jt-path', 'coupleData.' + roleKey + '.instagram');
            if (person.instagram) {
              var handle = String(person.instagram).replace(/^@/, '');
              igEl.textContent = '@' + handle;
              igEl.href = 'https://instagram.com/' + encodeURIComponent(handle);
              igEl.style.display = '';
            } else {
              igEl.style.display = 'none';
            }
          }
        });

        var bStoryGrid = document.querySelector('#stories .story-grid');
        if (bStoryGrid && !bStoryGrid.contains(document.activeElement)) {
          if (edStory.length > 0) {
            bStoryGrid.setAttribute('data-jt-structured', '1');
            bStoryGrid.innerHTML = edStory
              .map(function (s, idx) {
                return (
                  '<article class="story-card">' +
                    '<span class="story-card__num">' + String(idx + 1).padStart(2, '0') + '</span>' +
                    '<h3><span data-jt-path="loveStory.' + idx + '.year">' + escapeHtml(s.year || '') + '</span> \u00B7 <span data-jt-path="loveStory.' + idx + '.title">' + escapeHtml(s.title || '') + '</span></h3>' +
                    '<p data-jt-path="loveStory.' + idx + '.description">' + escapeHtml(s.description || '') + '</p>' +
                  '</article>'
                );
              })
              .join('');
          } else if (Array.isArray(edInv.loveStory)) {
            bStoryGrid.innerHTML = '';
          }
        }

        var bEventsGrid = document.querySelector('#events .events-two');
        if (bEventsGrid && edEvents.length > 0 && !bEventsGrid.contains(document.activeElement)) {
          bEventsGrid.setAttribute('data-jt-structured', '1');
          bEventsGrid.innerHTML = edEvents
            .map(function (evt, idx) {
              var mapHref = safeUrl(evt.mapsUrl) || 'https://maps.google.com';
              return (
                '<article class="event-box">' +
                  '<span class="event-box__kicker">Sesi ' + (idx === 0 ? 'Utama' : 'Lanjutan') + '</span>' +
                  '<h3 data-jt-path="eventsData.' + idx + '.title">' + escapeHtml(evt.title || 'Acara Pernikahan') + '</h3>' +
                  '<p>' +
                    escapeHtml(formatIndoDate(evt.date) || coupleDisplayDate) +
                    ' \u00B7 ' +
                    '<span data-jt-path="eventsData.' + idx + '.startTime">' + escapeHtml(evt.startTime || '08:00') + '</span>' +
                    ' \u2013 ' +
                    '<span data-jt-path="eventsData.' + idx + '.endTime">' + escapeHtml(evt.endTime || '12:00') + '</span> ' +
                    '<span data-jt-path="eventsData.' + idx + '.timezone">' + escapeHtml(evt.timezone || 'WIB') + '</span>' +
                  '</p>' +
                  '<p class="muted"><span data-jt-path="eventsData.' + idx + '.venueName">' + escapeHtml(evt.venueName || '') + '</span>' +
                    (evt.address ? ', <span data-jt-path="eventsData.' + idx + '.address">' + escapeHtml(evt.address) + '</span>' : '') +
                  '</p>' +
                  (evt.dressCode ? '<p class="muted" style="font-size:0.82rem;margin-top:6px;">Dress Code: <span data-jt-path="eventsData.' + idx + '.dressCode">' + escapeHtml(evt.dressCode) + '</span></p>' : '') +
                  '<a class="btn btn--sm btn--berry" href="' + escapeHtml(mapHref) + '" target="_blank" rel="noopener">Lihat Peta</a>' +
                '</article>'
              );
            })
            .join('');
        }

        var eventsWithRundownB = edEvents.filter(function (ev) {
          return Array.isArray(ev.rundown) && ev.rundown.length > 0;
        });
        if (eventsWithRundownB.length > 0) {
          var bTabBtns = document.querySelector('#events .tab-buttons');
          var bTabWrap = document.querySelector('#events .rundown-tabs');
          if (bTabBtns && bTabWrap && !bTabWrap.contains(document.activeElement)) {
            bTabWrap.setAttribute('data-jt-structured', '1');
            bTabWrap.querySelectorAll('.tab-panel').forEach(function (el) {
              el.remove();
            });
            bTabBtns.innerHTML = eventsWithRundownB
              .map(function (ev, i) {
                return (
                  '<button class="tab-btn' +
                  (i === 0 ? ' is-active' : '') +
                  '" type="button" data-tab="jt-' +
                  i +
                  '" role="tab" aria-selected="' +
                  (i === 0 ? 'true' : 'false') +
                  '">' +
                  escapeHtml('Susunan ' + (ev.title || 'Acara ' + (i + 1))) +
                  '</button>'
                );
              })
              .join('');
            eventsWithRundownB.forEach(function (ev, i) {
              var evOrigIdx = edEvents.indexOf(ev);
              var panel = document.createElement('div');
              panel.id = 'tab-jt-' + i;
              panel.className = 'tab-panel' + (i === 0 ? ' is-active' : '');
              panel.innerHTML =
                '<ul>' +
                ev.rundown
                  .map(function (rd, rIdx) {
                    return (
                      '<li><span data-jt-path="eventsData.' + evOrigIdx + '.rundown.' + rIdx + '.time">' +
                      escapeHtml(rd.time || '') +
                      '</span><strong data-jt-path="eventsData.' + evOrigIdx + '.rundown.' + rIdx + '.title">' +
                      escapeHtml(rd.title || '') +
                      '</strong></li>'
                    );
                  })
                  .join('') +
                '</ul>';
              bTabWrap.appendChild(panel);
            });
          }
        }

        var bDressNote = document.querySelector('#dresscode .live-strip p.muted');
        if (bDressNote) {
          bDressNote.setAttribute('data-jt-path', 'coupleData.dressCodeNote');
          if (document.activeElement !== bDressNote && edCouple.dressCodeNote != null) bDressNote.textContent = edCouple.dressCodeNote;
        }
        var bLiveLinks = document.querySelectorAll('#dresscode .live-strip__actions a');
        if (bLiveLinks[0]) {
          if (liveUrl) {
            bLiveLinks[0].href = liveUrl;
            bLiveLinks[0].style.display = '';
          } else {
            bLiveLinks[0].style.display = 'none';
          }
        }
        if (bLiveLinks[1]) {
          if (igFilter) {
            bLiveLinks[1].href = igFilter;
            bLiveLinks[1].style.display = '';
          } else {
            bLiveLinks[1].style.display = 'none';
          }
        }
        var bLiveStrip = document.querySelector('#dresscode .live-strip');
        if (bLiveStrip) {
          bLiveStrip.style.display = (!liveUrl && !igFilter && !edCouple.dressCodeNote && !inlineEditEnabled) ? 'none' : '';
        }

        var bGallery = document.querySelector('#gallery .editorial-gallery');
        if (bGallery && !bGallery.contains(document.activeElement)) {
          if (edGallery.length > 0) {
            bGallery.setAttribute('data-jt-structured', '1');
            bGallery.innerHTML = edGallery
              .slice(0, 12)
              .map(function (img, idx) {
                var cap = img.caption || 'Momen ' + (idx + 1);
                return (
                  '<button class="gal-tile" type="button" data-caption="' + escapeHtml(cap) + '">' +
                    '<img src="' + escapeHtml(safeUrl(img.imageUrl)) + '" alt="' + escapeHtml(cap) + '" data-jt-img-path="gallery.' + idx + '.imageUrl" data-jt-img-label="Foto Galeri ' + (idx + 1) + '" />' +
                  '</button>'
                );
              })
              .join('');
          } else if (Array.isArray(edInv.gallery)) {
            bGallery.innerHTML = '';
          }
        }

        if (edGifts.intro != null || inlineEditEnabled) {
          var bGiftsHead = document.querySelector('#gifts .sec-head');
          if (bGiftsHead) {
            var introP = document.getElementById('jt-blush-gift-intro');
            if (!introP) {
              introP = document.createElement('p');
              introP.id = 'jt-blush-gift-intro';
              introP.style.cssText = 'color:rgba(246,242,233,0.82);font-size:0.9rem;margin-top:10px;';
              bGiftsHead.appendChild(introP);
            }
            introP.setAttribute('data-jt-path', 'giftsData.intro');
            if (document.activeElement !== introP) introP.textContent = edGifts.intro || '';
          }
        }

        var bGifts = document.querySelector('#gifts .gift-cards');
        if (bGifts && (edBanks.length > 0 || qrisPhotoUrl || edGifts.physicalAddress || inlineEditEnabled) && !bGifts.contains(document.activeElement)) {
          bGifts.setAttribute('data-jt-structured', '1');
          var bHtml = edBanks
            .map(function (b, idx) {
              return (
                '<div class="gift-card">' +
                  '<span data-jt-path="giftsData.banks.' + idx + '.bankName">' + escapeHtml(b.bankName || 'Bank') + '</span>' +
                  '<strong data-jt-path="giftsData.banks.' + idx + '.accountNumber">' + escapeHtml(b.accountNumber || '') + '</strong>' +
                  '<small>a.n. <span data-jt-path="giftsData.banks.' + idx + '.accountHolder">' + escapeHtml(b.accountHolder || '') + '</span></small>' +
                  '<button class="btn btn--sm btn--outline copy-btn" type="button" data-copy="' +
                    escapeHtml(b.accountNumber || '') +
                  '">Salin Rekening</button>' +
                '</div>'
              );
            })
            .join('');
          if (qrisPhotoUrl) {
            bHtml +=
              '<div class="gift-card" style="align-items:center;text-align:center;">' +
                '<span>QRIS Digital</span>' +
                '<img src="' + escapeHtml(qrisPhotoUrl) + '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="max-width:160px;border-radius:8px;margin:8px auto;display:block;" />' +
              '</div>';
          } else if (inlineEditEnabled) {
            bHtml +=
              '<div class="gift-card" style="align-items:center;text-align:center;">' +
                '<span>QRIS Digital</span>' +
                '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="padding:14px;border:1.5px dashed rgba(245,158,11,0.8);border-radius:8px;cursor:pointer;font-size:12px;">Klik Unggah QRIS</div>' +
              '</div>';
          }
          if (edGifts.physicalAddress || inlineEditEnabled) {
            bHtml +=
              '<div class="gift-card">' +
                '<span>Kado Fisik</span>' +
                '<strong style="font-size:0.95rem;line-height:1.4;" data-jt-path="giftsData.recipientName">' + escapeHtml(edGifts.recipientName || edCoupleShort) + '</strong>' +
                '<small data-jt-path="giftsData.physicalAddress">' + escapeHtml(edGifts.physicalAddress || '') + '</small>' +
                '<button class="btn btn--sm btn--outline copy-btn" type="button" data-copy="' +
                  escapeHtml(edGifts.physicalAddress || '') +
                '">Salin Alamat</button>' +
              '</div>';
          }
          bGifts.innerHTML = bHtml;
        }

        var bClosingFam = document.querySelector('.closing-block p');
        if (bClosingFam && document.activeElement !== bClosingFam) {
          bClosingFam.setAttribute('data-jt-path', 'coupleData.closingMessage');
          if (edCouple.closingMessage != null) {
            bClosingFam.textContent = edCouple.closingMessage || (edCouple.coHosts ? 'Turut Mengundang: ' + edCouple.coHosts : '');
          }
        }

        var bToggleMap = {
          couple: sectionCfg.showCouple,
          stories: sectionCfg.showLoveStory,
          countdown: sectionCfg.showCountdown,
          events: sectionCfg.showEvents,
          gallery: sectionCfg.showGallery,
          gifts: sectionCfg.showGifts,
          rsvp: sectionCfg.showRsvp,
        };
        Object.keys(bToggleMap).forEach(function (secId) {
          var sec = document.getElementById(secId);
          if (sec) sec.style.display = bToggleMap[secId] === false ? 'none' : '';
        });
        var mb = document.getElementById('music-btn');
        if (mb) mb.style.display = sectionCfg.showMusic === false ? 'none' : '';
      } else {
        var coverEyeV = document.querySelector('#cover-gate .eyebrow');
        if (coverEyeV) {
          coverEyeV.setAttribute('data-jt-path', 'coupleData.greetingText');
          if (document.activeElement !== coverEyeV && edCouple.greetingText != null) coverEyeV.textContent = edCouple.greetingText;
        }
        var coverDateV = document.querySelector('.cover-gate__date');
        if (coverDateV) {
          coverDateV.setAttribute('data-jt-path', 'coupleData.weddingDateLabel');
          if (document.activeElement !== coverDateV && coupleDisplayDate) coverDateV.textContent = coupleDisplayDate;
        }
        var heroSubV = document.querySelector('#opening .hero-subtitle');
        if (heroSubV) {
          heroSubV.setAttribute('data-jt-path', 'coupleData.heroSubtitle');
          if (document.activeElement !== heroSubV && edCouple.heroSubtitle != null) heroSubV.textContent = edCouple.heroSubtitle;
        }

        var vArchArt = document.querySelector('.arch-art');
        if (vArchArt) {
          if (coverPhotoUrl) {
            vArchArt.innerHTML =
              '<img src="' +
              escapeHtml(coverPhotoUrl) +
              '" alt="' +
              escapeHtml(edCoupleShort) +
              '" data-jt-img-path="coverImageUrl" data-jt-img-label="Foto Sampul / Hero" style="width:100%;aspect-ratio:320/400;object-fit:cover;display:block;" />';
          } else {
            vArchArt.setAttribute('data-jt-img-path', 'coverImageUrl');
            vArchArt.setAttribute('data-jt-img-label', 'Unggah Foto Sampul / Hero');
          }
        }

        var qTextV = document.querySelector('#quote .quote-box__text');
        var qSrcV = document.querySelector('#quote .quote-box__cite');
        if (qTextV) {
          qTextV.setAttribute('data-jt-path', 'coupleData.openingQuote');
          if (document.activeElement !== qTextV && edCouple.openingQuote != null) {
            qTextV.textContent = edCouple.openingQuote ? '\u201C' + edCouple.openingQuote + '\u201D' : '';
          }
        }
        if (qSrcV) {
          qSrcV.setAttribute('data-jt-path', 'coupleData.quoteSource');
          if (document.activeElement !== qSrcV && edCouple.quoteSource != null) qSrcV.textContent = edCouple.quoteSource;
        }

        var vCards = document.querySelectorAll('#couple .person-card');
        [edBride, edGroom].forEach(function (person, idx) {
          var card = vCards[idx];
          if (!card) return;
          var roleKey = idx === 0 ? 'bride' : 'groom';
          var nick = person.nickname || (idx === 0 ? edBrideShort : edGroomShort);
          var pPhoto = idx === 0 ? bridePhotoUrl : groomPhotoUrl;
          var archWrap = card.querySelector('.person-card__arch');
          if (archWrap) {
            if (pPhoto) {
              archWrap.innerHTML =
                '<img src="' +
                escapeHtml(pPhoto) +
                '" alt="' +
                escapeHtml(person.fullName || nick) +
                '" data-jt-img-path="coupleData.' + roleKey + '.photoUrl" data-jt-img-label="' + (idx === 0 ? 'Foto Mempelai Wanita' : 'Foto Mempelai Pria') + '" style="width:100%;height:100%;object-fit:cover;border-radius:999px;display:block;" />';
            } else {
              var mono = card.querySelector('.monogram-circle');
              if (mono) mono.textContent = nick.charAt(0).toUpperCase();
              archWrap.setAttribute('data-jt-img-path', 'coupleData.' + roleKey + '.photoUrl');
              archWrap.setAttribute('data-jt-img-label', idx === 0 ? 'Unggah Foto Mempelai Wanita' : 'Unggah Foto Mempelai Pria');
            }
          }
          var nameEl = card.querySelector('.person-card__name');
          var parentsEl = card.querySelector('.person-card__parents');
          var igEl = card.querySelector('.social-pill');
          if (nameEl) {
            if (document.activeElement !== nameEl) nameEl.textContent = person.fullName || nick;
            nameEl.setAttribute('data-jt-path', 'coupleData.' + roleKey + '.fullName');
          }
          if (parentsEl && !parentsEl.contains(document.activeElement)) {
            parentsEl.setAttribute('data-jt-structured', '1');
            var roleLine = person.childOrder || (idx === 0 ? 'Putri dari' : 'Putra dari');
            parentsEl.innerHTML =
              '<span data-jt-path="coupleData.' + roleKey + '.childOrder">' + escapeHtml(roleLine) + '</span><br/>' +
              '<span data-jt-path="coupleData.' + roleKey + '.fatherName">' + escapeHtml(person.fatherName || '') + '</span>' +
              (person.motherName ? ' &amp; <span data-jt-path="coupleData.' + roleKey + '.motherName">' + escapeHtml(person.motherName) + '</span>' : '');
          }
          if (igEl) {
            igEl.setAttribute('data-jt-path', 'coupleData.' + roleKey + '.instagram');
            if (person.instagram) {
              var handle = String(person.instagram).replace(/^@/, '');
              igEl.textContent = '@' + handle;
              igEl.href = 'https://instagram.com/' + encodeURIComponent(handle);
              igEl.style.display = '';
            } else {
              igEl.style.display = 'none';
            }
          }
        });

        var vTimeline = document.querySelector('#stories .timeline');
        if (vTimeline && !vTimeline.contains(document.activeElement)) {
          if (edStory.length > 0) {
            vTimeline.setAttribute('data-jt-structured', '1');
            vTimeline.innerHTML = edStory
              .map(function (s, idx) {
                return (
                  '<div class="timeline__item">' +
                    '<span class="timeline__year" data-jt-path="loveStory.' + idx + '.year">' + escapeHtml(s.year || '') + '</span>' +
                    '<h3 data-jt-path="loveStory.' + idx + '.title">' + escapeHtml(s.title || '') + '</h3>' +
                    '<p data-jt-path="loveStory.' + idx + '.description">' + escapeHtml(s.description || '') + '</p>' +
                  '</div>'
                );
              })
              .join('');
          } else if (Array.isArray(edInv.loveStory)) {
            vTimeline.innerHTML = '';
          }
        }

        var vEventsGrid = document.querySelector('#events .events-grid');
        if (vEventsGrid && edEvents.length > 0 && !vEventsGrid.contains(document.activeElement)) {
          vEventsGrid.setAttribute('data-jt-structured', '1');
          vEventsGrid.innerHTML = edEvents
            .map(function (evt, idx) {
              var mapHref = safeUrl(evt.mapsUrl) || 'https://maps.google.com';
              return (
                '<article class="event-card">' +
                  '<span class="event-card__tag" data-jt-path="eventsData.' + idx + '.title">' + escapeHtml(evt.title || 'Acara Pernikahan') + '</span>' +
                  '<h3>' + escapeHtml(formatIndoDate(evt.date) || coupleDisplayDate) + '</h3>' +
                  '<p class="event-card__time">' +
                    '<span data-jt-path="eventsData.' + idx + '.startTime">' + escapeHtml(evt.startTime || '08:00') + '</span>' +
                    ' \u2013 ' +
                    '<span data-jt-path="eventsData.' + idx + '.endTime">' + escapeHtml(evt.endTime || '12:00') + '</span> ' +
                    '<span data-jt-path="eventsData.' + idx + '.timezone">' + escapeHtml(evt.timezone || 'WIB') + '</span>' +
                  '</p>' +
                  '<p class="event-card__place">' +
                    '<span data-jt-path="eventsData.' + idx + '.venueName">' + escapeHtml(evt.venueName || '') + '</span>' +
                    (evt.address ? '<br/><span data-jt-path="eventsData.' + idx + '.address">' + escapeHtml(evt.address) + '</span>' : '') +
                    (evt.dressCode ? '<br/><em>Dress Code: <span data-jt-path="eventsData.' + idx + '.dressCode">' + escapeHtml(evt.dressCode) + '</span></em>' : '') +
                  '</p>' +
                  '<a class="btn btn--sm btn--primary" href="' + escapeHtml(mapHref) + '" target="_blank" rel="noopener">Buka Google Maps</a>' +
                '</article>'
              );
            })
            .join('');
        }

        var combinedRundownV = [];
        edEvents.forEach(function (ev, evIdx) {
          if (Array.isArray(ev.rundown)) {
            ev.rundown.forEach(function (rd, rdIdx) {
              if (rd && (rd.time || rd.title)) combinedRundownV.push({ rd: rd, evIdx: evIdx, rdIdx: rdIdx });
            });
          }
        });
        var vRundownList = document.querySelector('.rundown-list');
        if (vRundownList && combinedRundownV.length > 0 && !vRundownList.contains(document.activeElement)) {
          vRundownList.setAttribute('data-jt-structured', '1');
          vRundownList.innerHTML = combinedRundownV
            .map(function (entry) {
              return (
                '<li><span data-jt-path="eventsData.' + entry.evIdx + '.rundown.' + entry.rdIdx + '.time">' +
                escapeHtml(entry.rd.time || '') +
                '</span><strong data-jt-path="eventsData.' + entry.evIdx + '.rundown.' + entry.rdIdx + '.title">' +
                escapeHtml(entry.rd.title || '') +
                '</strong></li>'
              );
            })
            .join('');
        }

        var vGallery = document.getElementById('gallery-grid');
        if (vGallery && !vGallery.contains(document.activeElement)) {
          if (edGallery.length > 0) {
            vGallery.setAttribute('data-jt-structured', '1');
            vGallery.innerHTML = edGallery
              .slice(0, 12)
              .map(function (img, idx) {
                var cap = img.caption || 'Momen ' + (idx + 1);
                return (
                  '<button class="gallery-item" type="button" data-caption="' + escapeHtml(cap) + '">' +
                    '<img src="' + escapeHtml(safeUrl(img.imageUrl)) + '" alt="' + escapeHtml(cap) + '" data-jt-img-path="gallery.' + idx + '.imageUrl" data-jt-img-label="Foto Galeri ' + (idx + 1) + '" />' +
                  '</button>'
                );
              })
              .join('');
          } else if (Array.isArray(edInv.gallery)) {
            vGallery.innerHTML = '';
          }
        }

        var vEtiquette = document.querySelector('#dresscode .etiquette-note');
        if (vEtiquette) {
          vEtiquette.setAttribute('data-jt-path', 'coupleData.dressCodeNote');
          if (document.activeElement !== vEtiquette && edCouple.dressCodeNote != null) vEtiquette.textContent = edCouple.dressCodeNote;
        }

        var vLiveCards = document.querySelectorAll('#live .info-card');
        if (vLiveCards[0]) {
          var liveA = vLiveCards[0].querySelector('a');
          if (liveUrl && liveA) {
            liveA.href = liveUrl;
            vLiveCards[0].style.display = '';
          } else if (!liveUrl) {
            vLiveCards[0].style.display = 'none';
          }
        }
        if (vLiveCards[1]) {
          var igA = vLiveCards[1].querySelector('a');
          if (igFilter && igA) {
            igA.href = igFilter;
            vLiveCards[1].style.display = '';
          } else if (!igFilter) {
            vLiveCards[1].style.display = 'none';
          }
        }
        var vLiveSec = document.getElementById('live');
        if (vLiveSec) {
          vLiveSec.style.display = (!liveUrl && !igFilter) ? 'none' : '';
        }

        var vGiftIntro = document.querySelector('#gifts .gift-intro');
        if (vGiftIntro) {
          vGiftIntro.setAttribute('data-jt-path', 'giftsData.intro');
          if (document.activeElement !== vGiftIntro && edGifts.intro != null) vGiftIntro.textContent = edGifts.intro;
        }

        var vGifts = document.querySelector('#gifts .gift-grid');
        if (vGifts && (edBanks.length > 0 || qrisPhotoUrl || edGifts.physicalAddress || inlineEditEnabled) && !vGifts.contains(document.activeElement)) {
          vGifts.setAttribute('data-jt-structured', '1');
          var vHtml = edBanks
            .map(function (b, idx) {
              return (
                '<div class="bank-card">' +
                  '<span class="bank-card__name" data-jt-path="giftsData.banks.' + idx + '.bankName">' + escapeHtml(b.bankName || 'Bank') + '</span>' +
                  '<strong class="bank-card__num" data-jt-path="giftsData.banks.' + idx + '.accountNumber">' + escapeHtml(b.accountNumber || '') + '</strong>' +
                  '<small>a.n. <span data-jt-path="giftsData.banks.' + idx + '.accountHolder">' + escapeHtml(b.accountHolder || '') + '</span></small>' +
                  '<button class="btn btn--sm btn--outline copy-btn" type="button" data-copy="' +
                    escapeHtml(b.accountNumber || '') +
                  '">Salin Nomor</button>' +
                '</div>'
              );
            })
            .join('');
          if (qrisPhotoUrl) {
            vHtml +=
              '<div class="bank-card" style="align-items:center;text-align:center;">' +
                '<span class="bank-card__name">QRIS Digital</span>' +
                '<img src="' + escapeHtml(qrisPhotoUrl) + '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="max-width:160px;border-radius:8px;margin:8px auto;display:block;" />' +
              '</div>';
          } else if (inlineEditEnabled) {
            vHtml +=
              '<div class="bank-card" style="align-items:center;text-align:center;">' +
                '<span class="bank-card__name">QRIS Digital</span>' +
                '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="padding:14px;border:1.5px dashed rgba(245,158,11,0.8);border-radius:8px;cursor:pointer;font-size:12px;">Klik Unggah QRIS</div>' +
              '</div>';
          }
          if (edGifts.physicalAddress || inlineEditEnabled) {
            vHtml +=
              '<div class="bank-card">' +
                '<span class="bank-card__name">Pengiriman Kado</span>' +
                '<strong class="bank-card__num" style="font-size:0.95rem;" data-jt-path="giftsData.recipientName">' + escapeHtml(edGifts.recipientName || edCoupleShort) + '</strong>' +
                '<small data-jt-path="giftsData.physicalAddress">' + escapeHtml(edGifts.physicalAddress || '') + '</small>' +
                '<button class="btn btn--sm btn--outline copy-btn" type="button" data-copy="' +
                  escapeHtml(edGifts.physicalAddress || '') +
                '">Salin Alamat</button>' +
              '</div>';
          }
          vGifts.innerHTML = vHtml;
        }

        var vFam = document.querySelector('.families-box p:last-child');
        if (vFam) {
          vFam.setAttribute('data-jt-path', 'coupleData.coHosts');
          if (document.activeElement !== vFam) {
            if (edCouple.coHosts != null && edCouple.coHosts !== '') {
              vFam.textContent = edCouple.coHosts;
            } else if (edBride.fatherName || edGroom.fatherName) {
              vFam.textContent =
                'Keluarga Besar ' +
                [edBride.fatherName, edGroom.fatherName].filter(Boolean).join(' & Keluarga Besar ');
            }
          }
        }
        var vClosingNote = document.querySelector('.closing-note');
        if (vClosingNote) {
          vClosingNote.setAttribute('data-jt-path', 'coupleData.closingMessage');
          if (document.activeElement !== vClosingNote && edCouple.closingMessage != null) vClosingNote.textContent = edCouple.closingMessage;
        }

        var vToggleMap = {
          couple: sectionCfg.showCouple,
          stories: sectionCfg.showLoveStory,
          countdown: sectionCfg.showCountdown,
          events: sectionCfg.showEvents,
          gallery: sectionCfg.showGallery,
          gifts: sectionCfg.showGifts,
          rsvp: sectionCfg.showRsvp,
        };
        Object.keys(vToggleMap).forEach(function (secId) {
          var sec = document.getElementById(secId);
          if (sec) sec.style.display = vToggleMap[secId] === false ? 'none' : '';
        });
        var mv = document.getElementById('music-btn');
        if (mv) mv.style.display = sectionCfg.showMusic === false ? 'none' : '';
      }
      syncMusicPolicy(edInv);

      var cdEl = document.getElementById('countdown-timer');
      if (cdEl && firstE.date) {
        cdEl.setAttribute(
          'data-target',
          firstE.date + 'T' + (firstE.startTime || '08:00') + ':00+07:00'
        );
      }

      var lsKey = isBlush ? 'be_wishes_v1' : 'vh_wishes_v1';
      var mappedWishes = edRsvps
        .filter(function (r) {
          return r && r.guestName;
        })
        .map(function (r) {
          return {
            name: r.guestName,
            status:
              r.attendance === 'hadir'
                ? 'Hadir'
                : r.attendance === 'tidak_hadir'
                  ? 'Berhalangan'
                  : isBlush
                    ? 'Hadir'
                    : 'InsyaAllah Hadir',
            message: r.message || 'Mengonfirmasi kehadiran.',
          };
        });
      try {
        global.localStorage.setItem(lsKey, JSON.stringify(mappedWishes));
      } catch (_e) {}

      var rsvpFormC = document.getElementById('rsvp-form');
      if (rsvpFormC && !rsvpFormC.__jtBound) {
        rsvpFormC.__jtBound = true;
        rsvpFormC.addEventListener(
          'submit',
          function () {
            var nameEl = document.getElementById('rsvp-name');
            var statusEl = document.getElementById('rsvp-status');
            var guestsEl = document.getElementById('rsvp-guests');
            var msgEl = document.getElementById('rsvp-message');
            var nameVal = nameEl ? nameEl.value.trim() : '';
            var msgVal = msgEl ? msgEl.value.trim() : '';
            if (!nameVal || !msgVal) return;
            var rawSt = statusEl ? String(statusEl.value).toLowerCase() : 'hadir';
            var mappedAtt = rawSt.includes('berhalangan') || rawSt.includes('tidak')
              ? 'tidak_hadir'
              : rawSt.includes('ragu') || rawSt.includes('insyaallah')
                ? 'ragu'
                : 'hadir';
            var countVal =
              mappedAtt === 'tidak_hadir'
                ? 0
                : Math.max(1, Number(guestsEl ? guestsEl.value : 1) || 1);
            postRsvpToServer({
              guestName: nameVal,
              attendance: mappedAtt,
              guestCount: countVal,
              message: msgVal,
            });
          },
          true
        );
      }
    };

    if (inv) {
      hydrateEditorialLive(inv);
    }
  }

  // ==========================================================================
  // CASE 2: 2.5D Multiplane Papercut Stage Templates (JW, BT, BL, SK)
  // ==========================================================================
  var stageDefs = [
    { key: 'JW', prefix: 'jw', defaultGreeting: 'Assalamu\u2019alaikum Wr. Wb.', defaultClosing: 'Matur Nuwun Sanget' },
    { key: 'BT', prefix: 'bt', defaultGreeting: 'Assalamu\u2019alaikum Wr. Wb.', defaultClosing: 'Wassalamu\u2019alaikum Wr. Wb.' },
    { key: 'BL', prefix: 'bl', defaultGreeting: 'Om Swastiastu', defaultClosing: 'Om Shanti Shanti Shanti Om' },
    { key: 'SK', prefix: 'sk', defaultGreeting: 'Assalamu\u2019alaikum Wr. Wb.', defaultClosing: 'Merupakan Kehormatan Bagi Kami' },
  ];

  for (var i = 0; i < stageDefs.length; i++) {
    if (global[stageDefs[i].key] && global[stageDefs[i].key].SCENE_BLOCKS) {
      activeStage = stageDefs[i];
      break;
    }
  }

  function installLiveModalEnhancer() {
    if (!activeStage || !p) return;
    var modalBackdrop = document.getElementById(p + '-modal-backdrop');
    var modalBody = document.getElementById(p + '-modal-body');
    var stageRoot = document.getElementById(p + '-stage-root');
    if (!modalBackdrop || !modalBody || !stageRoot || stageRoot.__jtLiveBound) return;
    stageRoot.__jtLiveBound = true;

    function enhanceModal(type) {
      modalBackdrop.setAttribute('data-jt-active-modal', type || '');
      var customHtml = renderStageLiveModal(type);
      if (customHtml) {
        modalBody.setAttribute('data-jt-structured', '1');
        modalBody.innerHTML = customHtml;
        var copyBtns = modalBody.querySelectorAll('[data-copy]');
        copyBtns.forEach(function (btn) {
          btn.addEventListener('click', function () {
            var val = btn.getAttribute('data-copy') || '';
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(val).catch(function () {});
            }
            var km = document.getElementById(p + '-kasih-msg');
            if (km) {
              km.innerHTML =
                '<div class="' + p + '-feedback">Berhasil disalin: ' + escapeHtml(val) + '</div>';
            }
          });
        });
        return;
      }

      if (type === 'galeri') {
        modalBody.querySelectorAll('[data-gal-idx]').forEach(function (card) {
          var gi = card.getAttribute('data-gal-idx');
          if (gi == null) return;
          var targetImg = card.querySelector('img') || card;
          targetImg.setAttribute('data-jt-img-path', 'gallery.' + gi + '.imageUrl');
          targetImg.setAttribute('data-jt-img-label', 'Foto Galeri ' + (Number(gi) + 1));
        });
      }

      if (type === 'rsvp') {
        var rsvpForm = document.getElementById(p + '-rsvp-form');
        if (rsvpForm) {
          rsvpForm.addEventListener('submit', function () {
            var guestInput = document.getElementById('rsvp-name');
            var statusInput = document.getElementById('rsvp-status');
            var paxInput = document.getElementById('rsvp-pax');
            var guest = guestInput ? guestInput.value.trim() : '';
            var rawStatus = statusInput ? statusInput.value : 'hadir';
            var mappedStatus =
              rawStatus === 'tidak'
                ? 'tidak_hadir'
                : rawStatus === 'ragu'
                  ? 'ragu'
                  : 'hadir';
            var pax =
              mappedStatus === 'tidak_hadir'
                ? 0
                : Math.max(1, Number(paxInput ? paxInput.value : 1) || 1);
            if (!guest) return;
            postRsvpToServer({
              guestName: guest,
              attendance: mappedStatus,
              guestCount: pax,
              message: '',
            });
          });
        }
      }

      if (type === 'ucapan') {
        var wishForm = document.getElementById(p + '-wish-form');
        if (wishForm) {
          var wishName = document.getElementById('wish-name');
          if (wishName && guestParam && !wishName.value) {
            wishName.value = guestParam;
          }
          wishForm.addEventListener(
            'submit',
            function () {
              var wnEl = document.getElementById('wish-name');
              var wtEl = document.getElementById('wish-text');
              var wn = wnEl ? wnEl.value.trim() : '';
              var wt = wtEl ? wtEl.value.trim() : '';
              if (!wn || !wt) return;
              postRsvpToServer({
                guestName: wn,
                attendance: 'hadir',
                guestCount: 1,
                message: wt,
              });
            },
            true
          );
        }
      }
    }

    stageRoot.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-jt-path],[data-jt-img-path],[data-jt-bg-path]')) {
        return;
      }
      var btn = e.target && e.target.closest ? e.target.closest('[data-modal]') : null;
      if (!btn) return;
      var modalType = btn.getAttribute('data-modal');
      global.setTimeout(function () {
        enhanceModal(modalType);
      }, 0);
    });
  }

  function renderStageLiveModal(type) {
    if (!activeStage || !p) return null;
    if (type === 'acara') {
      var cards = events
        .map(function (evt, idx) {
          var mapHref = safeUrl(evt.mapsUrl);
          return (
            '<div class="' + p + '-event-card">' +
              '<h4 data-jt-path="eventsData.' + idx + '.title">' + escapeHtml(evt.title || 'Acara Pernikahan') + '</h4>' +
              '<p>' +
                escapeHtml(formatIndoDate(evt.date)) +
                ' \u2022 ' +
                '<span data-jt-path="eventsData.' + idx + '.startTime">' + escapeHtml(evt.startTime || '') + '</span>' +
                (evt.endTime ? ' \u2013 <span data-jt-path="eventsData.' + idx + '.endTime">' + escapeHtml(evt.endTime) + '</span>' : '') +
                ' <span data-jt-path="eventsData.' + idx + '.timezone">' + escapeHtml(evt.timezone || 'WIB') + '</span>' +
              '</p>' +
              '<p>' +
                '<span data-jt-path="eventsData.' + idx + '.venueName">' + escapeHtml(evt.venueName || '') + '</span>' +
                (evt.address ? ' \u2014 <span data-jt-path="eventsData.' + idx + '.address">' + escapeHtml(evt.address) + '</span>' : '') +
              '</p>' +
              (mapHref
                ? '<a class="' + p + '-submit-btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none;margin-top:8px;" href="' +
                  escapeHtml(mapHref) +
                  '" target="_blank" rel="noopener noreferrer">Buka Google Maps</a>'
                : '') +
            '</div>'
          );
        })
        .join('');
      return '<h3 class="' + p + '-modal__title">Detail Acara</h3>' + cards;
    }

    if (type === 'kasih') {
      var bankCards = banks
        .map(function (b, idx) {
          return (
            '<div class="' + p + '-bank-card">' +
              '<div><strong data-jt-path="giftsData.banks.' + idx + '.bankName">' +
                escapeHtml(b.bankName) +
              '</strong><br><span style="font-size:13px;"><span data-jt-path="giftsData.banks.' + idx + '.accountNumber">' +
                escapeHtml(b.accountNumber) +
                '</span> \u2022 a.n. <span data-jt-path="giftsData.banks.' + idx + '.accountHolder">' +
                escapeHtml(b.accountHolder) +
              '</span></span></div>' +
              '<button type="button" class="' + p + '-copy-btn" data-copy="' +
                escapeHtml(b.accountNumber) +
              '">Salin</button>' +
            '</div>'
          );
        })
        .join('');

      var qrisHtml = safeUrl(gifts.qrisUrl)
        ? '<div class="' + p + '-bank-card" style="flex-direction:column;align-items:center;gap:8px;">' +
            '<strong>QRIS Digital</strong>' +
            '<img src="' + escapeHtml(safeUrl(gifts.qrisUrl)) + '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="max-width:180px;border-radius:8px;" />' +
          '</div>'
        : (inlineEditEnabled
            ? '<div class="' + p + '-bank-card" style="flex-direction:column;align-items:center;gap:8px;">' +
                '<strong>QRIS Digital</strong>' +
                '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="padding:14px;border:1.5px dashed rgba(245,158,11,0.8);border-radius:8px;cursor:pointer;font-size:12px;">Klik Unggah QRIS</div>' +
              '</div>'
            : '');

      var addrHtml = gifts.physicalAddress || inlineEditEnabled
        ? '<div class="' + p + '-bank-card">' +
            '<div><strong>Kirim Kado Fisik</strong><br><span style="font-size:12px;"><span data-jt-path="giftsData.recipientName">' +
              escapeHtml(gifts.recipientName || coupleShort) +
              '</span> \u2014 <span data-jt-path="giftsData.physicalAddress">' +
              escapeHtml(gifts.physicalAddress || '') +
            '</span></span></div>' +
            '<button type="button" class="' + p + '-copy-btn" data-copy="' +
              escapeHtml(gifts.physicalAddress || '') +
            '">Salin</button>' +
          '</div>'
        : '';

      return (
        '<h3 class="' + p + '-modal__title">Tanda Kasih</h3>' +
        '<p class="' + p + '-quote-sm" data-jt-path="giftsData.intro" style="margin-top:0;margin-bottom:14px;">' +
          escapeHtml(
            gifts.intro ||
              'Kehadiran dan doa restu Anda merupakan anugerah terindah bagi kami. Apabila berkenan mengirimkan tanda kasih:'
          ) +
        '</p>' +
        bankCards +
        qrisHtml +
        addrHtml +
        '<div id="' + p + '-kasih-msg"></div>'
      );
    }

    return null;
  }

  hydrateStageLive = function () {
    if (!inv || !activeStage) return;
    NS = global[activeStage.key];
    p = activeStage.prefix;

    var coverNames = document.querySelectorAll('.dl-cover__names');
    if (coverNames.length >= 2) {
      if (document.activeElement !== coverNames[0]) coverNames[0].textContent = groomShort;
      coverNames[0].setAttribute('data-jt-path', 'coupleData.groom.nickname');
      if (document.activeElement !== coverNames[1]) coverNames[1].textContent = brideShort;
      coverNames[1].setAttribute('data-jt-path', 'coupleData.bride.nickname');
    }
    var coverSub = document.querySelector('.dl-cover__sub');
    if (coverSub) {
      coverSub.setAttribute('data-jt-path', 'coupleData.weddingDateLabel');
      if (document.activeElement !== coverSub && (couple.weddingDateLabel || couple.city)) {
        coverSub.textContent = couple.weddingDateLabel || couple.city || '';
      }
    }
    document.title = 'The Wedding of ' + coupleShort;

    var eventsSummaryHtml = events
      .slice(0, 2)
      .map(function (evt, idx) {
        return (
          '<strong data-jt-path="eventsData.' + idx + '.title">' +
          escapeHtml(evt.title) +
          '</strong>: <span data-jt-path="eventsData.' + idx + '.startTime">' +
          escapeHtml(evt.startTime || '') +
          '</span>' +
          (evt.endTime ? ' \u2013 <span data-jt-path="eventsData.' + idx + '.endTime">' + escapeHtml(evt.endTime) + '</span>' : '') +
          ' <span data-jt-path="eventsData.' + idx + '.timezone">' +
          escapeHtml(evt.timezone || 'WIB') + '</span>'
        );
      })
      .join('<br>');

    var venueLineHtml = events[0]
      ? '<span data-jt-path="eventsData.0.venueName">' + escapeHtml(events[0].venueName || '') + '</span>' +
        (couple.city ? ', <span data-jt-path="coupleData.city">' + escapeHtml(couple.city) + '</span>' : '')
      : (couple.city ? '<span data-jt-path="coupleData.city">' + escapeHtml(couple.city) + '</span>' : '');

    var updatedBlockHtmlById = {};

    function hydrateBlocks(blocks) {
      if (!Array.isArray(blocks)) return;
      blocks.forEach(function (block) {
        if (block.id === 'a1-title') {
          block.html =
            '<div class="' + p + '-text-panel" data-jt-structured="1" style="top: 80px;">' +
              '<p class="' + p + '-eyebrow">The Wedding Of</p>' +
              '<h2 class="' + p + '-display" style="font-size:42px;">' +
                '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(groomShort) + '</span>' +
                ' &amp; ' +
                '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(brideShort) + '</span>' +
              '</h2>' +
              '<p class="' + p + '-quote-sm" data-jt-path="coupleData.city" style="letter-spacing:0.16em;text-transform:uppercase;font-size:11px;margin-top:8px;">' +
                escapeHtml(couple.city || (inv.theme && inv.theme.name) || 'Hari Bahagia Kami') +
              '</p>' +
            '</div>';
          updatedBlockHtmlById[block.id] = block.html;
        } else if (block.id === 'a2-poem') {
          block.html =
            '<div class="' + p + '-text-panel ' + p + '-text-panel--top" data-jt-structured="1">' +
              '<p class="' + p + '-eyebrow" data-jt-path="coupleData.greetingText">' + escapeHtml(couple.greetingText || activeStage.defaultGreeting) + '</p>' +
              '<p class="' + p + '-quote" data-jt-path="coupleData.openingQuote">\u201C' +
                escapeHtml(
                  couple.openingQuote ||
                    'Dengan memohon rahmat dan ridho Tuhan Yang Maha Esa, dua hati berjanji melangkah bersama selamanya.'
                ) +
              '\u201D</p>' +
              '<p class="' + p + '-quote-sm" data-jt-path="coupleData.quoteSource" style="' + (couple.quoteSource ? '' : 'display:none;') + '">' + escapeHtml(couple.quoteSource || '') + '</p>' +
            '</div>';
          updatedBlockHtmlById[block.id] = block.html;
        } else if (block.id === 'a3-profile') {
          block.html =
            '<div class="' + p + '-text-panel ' + p + '-text-panel--lower" data-jt-structured="1">' +
              '<div class="' + p + '-couple-card">' +
                '<div>' +
                  '<p class="' + p + '-eyebrow" data-jt-path="coupleData.groom.childOrder">' + escapeHtml(groom.childOrder || 'Mempelai Pria') + '</p>' +
                  '<h3 class="' + p + '-person-name" data-jt-path="coupleData.groom.fullName">' + escapeHtml(groom.fullName || groomShort) + '</h3>' +
                  '<p class="' + p + '-person-parents">' +
                    '<span data-jt-path="coupleData.groom.fatherName">' + escapeHtml(groom.fatherName || '') + '</span>' +
                    (groom.motherName ? ' &amp; <span data-jt-path="coupleData.groom.motherName">' + escapeHtml(groom.motherName) + '</span>' : '') +
                  '</p>' +
                '</div>' +
                '<div class="' + p + '-divider"></div>' +
                '<div>' +
                  '<p class="' + p + '-eyebrow" data-jt-path="coupleData.bride.childOrder">' + escapeHtml(bride.childOrder || 'Mempelai Wanita') + '</p>' +
                  '<h3 class="' + p + '-person-name" data-jt-path="coupleData.bride.fullName">' + escapeHtml(bride.fullName || brideShort) + '</h3>' +
                  '<p class="' + p + '-person-parents">' +
                    '<span data-jt-path="coupleData.bride.fatherName">' + escapeHtml(bride.fatherName || '') + '</span>' +
                    (bride.motherName ? ' &amp; <span data-jt-path="coupleData.bride.motherName">' + escapeHtml(bride.motherName) + '</span>' : '') +
                  '</p>' +
                '</div>' +
              '</div>' +
            '</div>';
          updatedBlockHtmlById[block.id] = block.html;
        } else if (block.id === 'a4-date') {
          block.html =
            '<div class="' + p + '-text-panel" data-jt-structured="1" style="top: 78px;">' +
              '<span class="' + p + '-date-badge">Save The Date</span>' +
              '<h3 class="' + p + '-display" data-jt-path="coupleData.weddingDateLabel" style="font-size:33px;">' +
                escapeHtml(couple.weddingDateLabel || formatIndoDate(events[0] && events[0].date) || '') +
              '</h3>' +
              '<p class="' + p + '-quote-sm" style="margin-top:10px;">' +
                eventsSummaryHtml +
                (venueLineHtml ? '<br>' + venueLineHtml : '') +
              '</p>' +
            '</div>';
          updatedBlockHtmlById[block.id] = block.html;
        } else if (block.id === 'a5-menu') {
          block.html =
            '<div class="' + p + '-menu-panel" data-jt-structured="1">' +
              '<p class="' + p + '-eyebrow" data-jt-path="coupleData.closingGreeting">' + escapeHtml(couple.closingGreeting || activeStage.defaultClosing) + '</p>' +
              '<h3 class="' + p + '-display" style="font-size:32px;">' +
                '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(groomShort) + '</span>' +
                ' &amp; ' +
                '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(brideShort) + '</span>' +
              '</h3>' +
              '<p class="' + p + '-quote-sm" data-jt-path="coupleData.closingMessage" style="margin-top:2px;">' +
                escapeHtml(
                  couple.closingMessage ||
                    'Merupakan kehormatan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberi doa restu.'
                ) +
              '</p>' +
              '<div class="' + p + '-menu-grid">' +
                '<button type="button" class="' + p + '-menu-btn" data-modal="acara">Detail Acara</button>' +
                '<button type="button" class="' + p + '-menu-btn" data-modal="rsvp">Konfirmasi RSVP</button>' +
                '<button type="button" class="' + p + '-menu-btn" data-modal="ucapan">Doa &amp; Ucapan</button>' +
                '<button type="button" class="' + p + '-menu-btn" data-modal="galeri">Galeri</button>' +
                '<button type="button" class="' + p + '-menu-btn ' + p + '-menu-btn--wide" data-modal="kasih">Kirim Tanda Kasih</button>' +
              '</div>' +
            '</div>';
          updatedBlockHtmlById[block.id] = block.html;
        }
        if (Array.isArray(block.children)) {
          hydrateBlocks(block.children);
        }
      });
    }

    hydrateBlocks(NS.SCENE_BLOCKS);

    // Sync already-mounted DOM panels on the stage (so Quick Panel & inline edits appear live!)
    var stageRootEl = document.getElementById(p + '-stage-root');
    if (stageRootEl) {
      Object.keys(updatedBlockHtmlById).forEach(function (bid) {
        var blockNode = stageRootEl.querySelector('[data-block-id="' + bid + '"]');
        if (!blockNode || blockNode.contains(document.activeElement)) return;
        var svgLayer = blockNode.querySelector('.' + p + '-layer-svg');
        blockNode.querySelectorAll('.' + p + '-text-panel, .' + p + '-menu-panel').forEach(function (oldP) {
          if (oldP.parentNode === blockNode) blockNode.removeChild(oldP);
        });
        var tmp = document.createElement('div');
        tmp.innerHTML = updatedBlockHtmlById[bid];
        while (tmp.firstChild) {
          blockNode.appendChild(tmp.firstChild);
        }
        if (svgLayer && svgLayer.parentNode === blockNode && blockNode.firstChild !== svgLayer) {
          blockNode.insertBefore(svgLayer, blockNode.firstChild);
        }
      });
    }

    var liveWishes = rsvps
      .filter(function (r) {
        return r && r.guestName;
      })
      .map(function (r) {
        return {
          name: r.guestName,
          text:
            r.message ||
            (r.attendance === 'hadir'
              ? 'InsyaAllah hadir (' + (r.guestCount || 1) + ' tamu).'
              : r.attendance === 'tidak_hadir'
                ? 'Berhalangan hadir, turut mendoakan yang terbaik.'
                : 'Masih menyesuaikan jadwal.'),
        };
      });

    if (liveWishes.length > 0) {
      NS.INITIAL_WISHES = liveWishes.slice();
    }

    if (gallery.length > 0 && NS.ASSETS) {
      NS.ASSETS.galleryCards = gallery.map(function (img, idx) {
        var src = safeUrl(img.imageUrl);
        var cap = escapeHtml(img.caption || 'Momen ' + (idx + 1));
        return (
          '<div style="width:100%;height:100%;position:relative;overflow:hidden;border-radius:8px;">' +
            '<img src="' + escapeHtml(src) + '" alt="' + cap + '" data-jt-img-path="gallery.' + idx + '.imageUrl" data-jt-img-label="Foto Galeri ' + (idx + 1) + '" style="width:100%;height:100%;object-fit:cover;display:block;" />' +
          '</div>'
        );
      });
    }

    // Refresh currently open modal if events/gifts/gallery changed while open
    var backdrop = document.getElementById(p + '-modal-backdrop');
    var modalBodyLive = document.getElementById(p + '-modal-body');
    if (backdrop && modalBodyLive && backdrop.getAttribute('aria-hidden') === 'false') {
      var activeMType = backdrop.getAttribute('data-jt-active-modal');
      if (activeMType === 'acara' || activeMType === 'kasih') {
        var refreshedHtml = renderStageLiveModal(activeMType);
        if (refreshedHtml && !modalBodyLive.contains(document.activeElement)) {
          modalBodyLive.setAttribute('data-jt-structured', '1');
          modalBodyLive.innerHTML = refreshedHtml;
        }
      }
    }
    var stageMusicBtn = document.getElementById(p + '-music-btn');
    if (stageMusicBtn) {
      var stageShowMusic = !(inv.sectionConfig && inv.sectionConfig.showMusic === false);
      stageMusicBtn.style.display = stageShowMusic ? '' : 'none';
    }
    syncMusicPolicy(inv);
  };

  if (inv && activeStage) {
    hydrateStageLive();
  }


  function hydrateNikahKitTemplate(data) {
    var nkScript = document.getElementById('nikahkit-data');
    var hasNkSections = document.querySelector('[data-nk-section]');
    if (!nkScript && !hasNkSections) return false;

    var couple = data.coupleData || {};
    var groom = couple.groom || {};
    var bride = couple.bride || {};
    var events = Array.isArray(data.eventsData) ? data.eventsData : [];
    var stories = Array.isArray(data.loveStory) ? data.loveStory : [];
    var gallery = Array.isArray(data.gallery) ? data.gallery : [];
    var gifts = data.giftsData || {};
    var banks = Array.isArray(gifts.banks) ? gifts.banks : [];
    var sec = data.sectionConfig || {};
    var firstEvt = events[0] || {};
    var guest = guestParam || 'Tamu Kehormatan';
    var pair =
      (bride.nickname || groom.nickname)
        ? (bride.nickname || '') + (bride.nickname && groom.nickname ? ' & ' : '') + (groom.nickname || '')
        : '';
    var coverUrl = safeUrl(data.coverImageUrl);
    var closingUrl = safeUrl(couple.closingPhotoUrl) || coverUrl;
    var livePhotoUrl = safeUrl(couple.liveStreamPhotoUrl);
    var filterPhotoUrl = safeUrl(couple.igFilterPhotoUrl);
    var qrisUrl = safeUrl(gifts.qrisUrl);
    var formattedFirstDate =
      couple.weddingDateLabel || formatIndoDate(firstEvt.date || '') || '';

    // 1. Update #nikahkit-data JSON before/alongside runtime
    if (nkScript) {
      try {
        var nkJson = JSON.parse(nkScript.textContent || '{}');
        if (nkJson && nkJson.content) {
          var c = nkJson.content;
          if (c.bride) {
            if (bride.nickname) c.bride.nickname = bride.nickname;
            if (bride.fullName) c.bride.fullName = bride.fullName;
            if (bride.childOrder) c.bride.childOrder = bride.childOrder;
            if (bride.fatherName) c.bride.father = bride.fatherName;
            if (bride.motherName) c.bride.mother = bride.motherName;
            if (bride.instagram) c.bride.social = '@' + String(bride.instagram).replace(/^@/, '');
            if (safeUrl(bride.photoUrl)) c.bride.photo = { url: safeUrl(bride.photoUrl) };
          }
          if (c.groom) {
            if (groom.nickname) c.groom.nickname = groom.nickname;
            if (groom.fullName) c.groom.fullName = groom.fullName;
            if (groom.childOrder) c.groom.childOrder = groom.childOrder;
            if (groom.fatherName) c.groom.father = groom.fatherName;
            if (groom.motherName) c.groom.mother = groom.motherName;
            if (groom.instagram) c.groom.social = '@' + String(groom.instagram).replace(/^@/, '');
            if (safeUrl(groom.photoUrl)) c.groom.photo = { url: safeUrl(groom.photoUrl) };
          }
          if (c.cover && couple.greetingText) c.cover.kicker = couple.greetingText;
          if (c.opening) {
            if (couple.greetingText) c.opening.greeting = couple.greetingText;
            if (couple.heroSubtitle) c.opening.text = couple.heroSubtitle;
          }
          if (c.quote) {
            if (couple.openingQuote) c.quote.text = couple.openingQuote;
            if (couple.quoteSource) c.quote.source = couple.quoteSource;
          }
          if (events.length > 0) {
            c.events = events.map(function (ev) {
              return {
                title: ev.title || '',
                start: (ev.date || '2027-06-19') + 'T' + (ev.startTime || '08:00'),
                end: ev.endTime ? (ev.date || '2027-06-19') + 'T' + ev.endTime : '',
                place: ev.venueName || '',
                address: ev.address || '',
                maps: safeUrl(ev.mapsUrl) || '',
                note: ev.dressCode || '',
              };
            });
          }
          if (stories.length > 0) {
            var oldStories = Array.isArray(c.stories) ? c.stories : [];
            c.stories = stories.map(function (st, idx) {
              var oldPh = oldStories[idx] && oldStories[idx].photo ? oldStories[idx].photo : undefined;
              var nextPh = safeUrl(st.photoUrl) ? { url: safeUrl(st.photoUrl) } : oldPh;
              return {
                title: st.title || '',
                when: st.year || '',
                place: '',
                text: st.description || '',
                photo: nextPh,
              };
            });
          }
          if (gallery.length > 0) {
            c.gallery = gallery
              .filter(function (g) {
                return safeUrl(g.imageUrl);
              })
              .map(function (g) {
                return { url: safeUrl(g.imageUrl), alt: g.caption || '' };
              });
          }
          if (couple.dressCodeNote && c.dresscode) c.dresscode.text = couple.dressCodeNote;
          var allRundown = [];
          events.forEach(function (ev) {
            if (Array.isArray(ev.rundown)) {
              ev.rundown.forEach(function (rd) {
                allRundown.push({ time: rd.time || '', title: rd.title || '', note: '' });
              });
            }
          });
          if (allRundown.length > 0) c.rundown = allRundown;
          if (c.live) {
            if (livePhotoUrl) c.live.photo = { url: livePhotoUrl };
            if (safeUrl(couple.liveStreamUrl)) {
              c.live.links = [{ label: 'Live Streaming', url: safeUrl(couple.liveStreamUrl) }];
            }
          }
          if (c.filter) {
            if (filterPhotoUrl) c.filter.photo = { url: filterPhotoUrl };
            if (safeUrl(couple.igFilterUrl)) c.filter.url = safeUrl(couple.igFilterUrl);
          }
          if (c.gifts) {
            if (gifts.intro) c.gifts.text = gifts.intro;
            if (banks.length > 0) {
              c.gifts.accounts = banks.map(function (b) {
                return {
                  bank: b.bankName || '',
                  number: b.accountNumber || '',
                  holder: b.accountHolder || '',
                };
              });
            }
            if (gifts.physicalAddress) c.gifts.address = gifts.physicalAddress;
            if (gifts.recipientName) c.gifts.addressName = gifts.recipientName;
          }
          if (couple.coHosts && c.families) c.families.other = couple.coHosts;
          if (c.closing) {
            if (couple.closingMessage) c.closing.text = couple.closingMessage;
            if (couple.closingGreeting) c.closing.salam = couple.closingGreeting;
            if (closingUrl) c.closing.photo = { url: closingUrl };
          }
          nkScript.textContent = JSON.stringify(nkJson);
        }
      } catch (_e) {
        // Ignore JSON parse fallback
      }
    }

    // 2. Patch title
    if (pair) {
      document.title = 'Undangan Pernikahan ' + pair;
    }

    // 3. Cover & Stage images & text
    if (coverUrl) {
      var coverImgWraps = document.querySelectorAll('[data-nk-f="cover.photo"]');
      for (var ci = 0; ci < coverImgWraps.length; ci++) {
        var el = coverImgWraps[ci];
        if (el.tagName === 'IMG') {
          el.setAttribute('src', coverUrl);
        } else {
          var innerImg = el.querySelector('img');
          if (innerImg) innerImg.setAttribute('src', coverUrl);
        }
      }
    }

    function setNkText(field, val) {
      if (!val) return;
      var nodes = document.querySelectorAll('[data-nk-f="' + field + '"]');
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].textContent = val;
      }
    }

    if (couple.greetingText) {
      setNkText('cover.kicker', couple.greetingText);
      setNkText('opening.greeting', couple.greetingText);
    }
    if (couple.heroSubtitle) setNkText('opening.text', couple.heroSubtitle);
    if (couple.openingQuote) {
      var hasQuoteTr = Boolean(document.querySelector('[data-nk-f="quote.translation"]'));
      var isArabicQuote = /[\u0600-\u06FF]/.test(couple.openingQuote);
      if (hasQuoteTr && !isArabicQuote) {
        setNkText('quote.translation', '\u201C' + couple.openingQuote + '\u201D');
      } else {
        setNkText('quote.text', couple.openingQuote);
      }
    }
    if (couple.quoteSource) setNkText('quote.source', couple.quoteSource);
    if (guest) setNkText('cover.guest', guest);
    if (bride.nickname || groom.nickname) {
      var hashTag = '#' + (bride.nickname || '').replace(/[^a-zA-Z0-9]/g, '') + (groom.nickname || '').replace(/[^a-zA-Z0-9]/g, '');
      if (hashTag.length > 1) setNkText('cover.hashtag', hashTag);
    }

    // Couple nicknames (cover h1 holds combined "A & B" with individual editable spans)
    var coverNamesEl = document.querySelector('#cover .inv-cover__names');
    if (coverNamesEl && !coverNamesEl.contains(document.activeElement)) {
      coverNamesEl.setAttribute('data-jt-structured', '1');
      coverNamesEl.innerHTML =
        '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(bride.nickname || 'Mempelai Wanita') + '</span>' +
        ' &amp; ' +
        '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(groom.nickname || 'Mempelai Pria') + '</span>';
    }
    var stageBride = document.querySelector('.nk-stage__names [data-nk-f="bride.nickname"]');
    if (stageBride && bride.nickname && document.activeElement !== stageBride) stageBride.textContent = bride.nickname;
    var stageGroom = document.querySelector('.nk-stage__names [data-nk-f="groom.nickname"]');
    if (stageGroom && groom.nickname && document.activeElement !== stageGroom) stageGroom.textContent = groom.nickname;

    // Cover & stage date
    if (formattedFirstDate) {
      var cdEls = document.querySelectorAll('.inv-cover__date, .nk-stage__date');
      for (var di = 0; di < cdEls.length; di++) {
        cdEls[di].textContent = formattedFirstDate;
      }
    }

    // 4. Couple profiles (photos, full name, parents, social)
    function setNkImg(field, url, altText) {
      if (!url) return;
      var nodes = document.querySelectorAll('[data-nk-f="' + field + '"]');
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var targetImg = node.tagName === 'IMG' ? node : node.querySelector('img');
        if (targetImg) {
          if (targetImg.getAttribute('src') !== url) targetImg.setAttribute('src', url);
          if (altText) targetImg.setAttribute('alt', altText);
        }
      }
    }

    setNkImg('bride.photo', safeUrl(bride.photoUrl), bride.fullName || bride.nickname);
    setNkImg('groom.photo', safeUrl(groom.photoUrl), groom.fullName || groom.nickname);
    setNkText('bride.fullName', bride.fullName);
    setNkText('groom.fullName', groom.fullName);
    if (bride.fatherName || bride.motherName) {
      var bParents =
        (bride.childOrder ? bride.childOrder + ' ' : '') +
        [bride.fatherName, bride.motherName].filter(Boolean).join(' & ');
      setNkText('bride.father', bParents);
    }
    if (groom.fatherName || groom.motherName) {
      var gParents =
        (groom.childOrder ? groom.childOrder + ' ' : '') +
        [groom.fatherName, groom.motherName].filter(Boolean).join(' & ');
      setNkText('groom.father', gParents);
    }
    if (bride.instagram) {
      var bIg = '@' + String(bride.instagram).replace(/^@/, '');
      setNkText('bride.social', bIg);
      var bSocialNodes = document.querySelectorAll('a[data-nk-f="bride.social"]');
      for (var bi = 0; bi < bSocialNodes.length; bi++) {
        bSocialNodes[bi].setAttribute('href', 'https://instagram.com/' + bIg.slice(1));
      }
    }
    if (groom.instagram) {
      var gIg = '@' + String(groom.instagram).replace(/^@/, '');
      setNkText('groom.social', gIg);
      var gSocialNodes = document.querySelectorAll('a[data-nk-f="groom.social"]');
      for (var gi = 0; gi < gSocialNodes.length; gi++) {
        gSocialNodes[gi].setAttribute('href', 'https://instagram.com/' + gIg.slice(1));
      }
    }

    // 5. Love Story list & photos
    var storyList = document.querySelector('#stories .inv-story__list');
    if (storyList && stories.length > 0) {
      var storySig = JSON.stringify(stories.map(function (st) { return [st.year || '', st.title || '', st.description || '', safeUrl(st.photoUrl)]; }));
      if (storyList.__jtSig !== storySig) {
        var existingStoryImgs = storyList.querySelectorAll('img');
        var savedStorySrcs = storyList.__jtSavedSrcs || [];
        if (!savedStorySrcs.length) {
          for (var si = 0; si < existingStoryImgs.length; si++) {
            savedStorySrcs.push(existingStoryImgs[si].getAttribute('src') || '');
          }
          storyList.__jtSavedSrcs = savedStorySrcs;
        }
        storyList.innerHTML = stories
          .map(function (st, idx) {
            var photo = safeUrl(st.photoUrl) || savedStorySrcs[idx] || '';
            return (
              '<li class="inv-story__item">' +
              '<span class="inv-story__dot" aria-hidden="true"></span>' +
              '<p class="inv-story__when">' +
              escapeHtml(st.year || '') +
              '</p>' +
              '<h3 class="inv-story__title">' +
              escapeHtml(st.title || '') +
              '</h3>' +
              '<p class="inv-story__text">' +
              escapeHtml(st.description || '') +
              '</p>' +
              (photo
                ? '<img class="inv-story__photo" src="' +
                  escapeHtml(photo) +
                  '" alt="' +
                  escapeHtml(st.title || '') +
                  '" loading="lazy" decoding="async">'
                : '') +
              '</li>'
            );
          })
          .join('');
        storyList.__jtSig = storySig;
      }
    }

    // 6. Countdown target
    if (firstEvt.date) {
      var isoTarget =
        firstEvt.date + 'T' + (firstEvt.startTime || '08:00') + ':00+07:00';
      var cdTargets = document.querySelectorAll('[data-nk-countdown-end]');
      for (var ct = 0; ct < cdTargets.length; ct++) {
        cdTargets[ct].setAttribute('data-nk-countdown-end', isoTarget);
      }
    }

    // 7. Gallery photos
    var validGallery = gallery.filter(function (g) {
      return safeUrl(g.imageUrl);
    });
    var galWrap = document.querySelector('#gallery .nk-gallery');
    if (galWrap && validGallery.length > 0) {
      var galSig = JSON.stringify(validGallery.map(function (g) { return [safeUrl(g.imageUrl), g.caption || '']; }));
      if (galWrap.__jtSig !== galSig) {
        galWrap.innerHTML = validGallery
          .map(function (g, idx) {
            var u = escapeHtml(safeUrl(g.imageUrl));
            var cap = escapeHtml(g.caption || 'Foto galeri ' + (idx + 1));
            return (
              '<button type="button" class="nk-gallery__item" aria-label="Lihat foto ' +
              (idx + 1) +
              ' dari ' +
              validGallery.length +
              '"><img class="nk-frame" src="' +
              u +
              '" alt="' +
              cap +
              '" loading="lazy" decoding="async"></button>'
            );
          })
          .join('');
        galWrap.__jtSig = galSig;
      }
    }

    // 8. Events
    var evWrap = document.querySelector('#events .inv-event');
    if (evWrap && events.length > 0) {
      evWrap.innerHTML = events
        .map(function (ev) {
          var fDate = formatIndoDate(ev.date || '');
          var tRange =
            (ev.startTime || '08:00') +
            (ev.endTime ? ' – ' + ev.endTime : '') +
            ' ' +
            (ev.timezone || 'WIB');
          var maps = safeUrl(ev.mapsUrl);
          return (
            '<div class="inv-event__card">' +
            '<h3 class="inv-event__title">' +
            escapeHtml(ev.title || 'Acara') +
            '</h3>' +
            (fDate
              ? '<p class="inv-event__date"><time datetime="' +
                escapeHtml(ev.date || '') +
                '">' +
                escapeHtml(fDate) +
                '</time></p>'
              : '') +
            '<p class="inv-event__time">' +
            escapeHtml(tRange) +
            '</p>' +
            (ev.venueName
              ? '<p class="inv-event__place">' + escapeHtml(ev.venueName) + '</p>'
              : '') +
            (ev.address
              ? '<p class="inv-event__address">' + escapeHtml(ev.address) + '</p>'
              : '') +
            (ev.dressCode
              ? '<p class="inv-event__note">Busana: ' + escapeHtml(ev.dressCode) + '</p>'
              : '') +
            (maps
              ? '<div class="nk-btns"><a class="nk-btn" href="' +
                escapeHtml(maps) +
                '" target="_blank" rel="noopener noreferrer">Buka Google Maps</a></div>'
              : '') +
            '</div>'
          );
        })
        .join('');
    }

    // 9. Dress code note
    if (couple.dressCodeNote) {
      setNkText('dresscode.text', couple.dressCodeNote);
    }

    // 10. Rundown items
    var combinedRundown = [];
    events.forEach(function (ev) {
      if (Array.isArray(ev.rundown)) {
        ev.rundown.forEach(function (rd) {
          if (rd && (rd.time || rd.title)) combinedRundown.push(rd);
        });
      }
    });
    if (combinedRundown.length > 0) {
      var rdList = document.querySelector('#rundown ol, #rundown ul');
      if (rdList) {
        rdList.innerHTML = combinedRundown
          .map(function (rd) {
            return (
              '<li class="inv-rundown__item">' +
              '<span class="inv-rundown__time">' +
              escapeHtml(rd.time || '') +
              '</span> ' +
              '<span class="inv-rundown__title">' +
              escapeHtml(rd.title || '') +
              '</span>' +
              '</li>'
            );
          })
          .join('');
      }
    }

    // 11. Live Stream & IG Filter
    setNkImg('live.photo', livePhotoUrl, 'Live Streaming');
    if (safeUrl(couple.liveStreamUrl)) {
      var liveLinks = document.querySelectorAll('#live a[href]');
      if (liveLinks.length > 0) {
        liveLinks[0].setAttribute('href', safeUrl(couple.liveStreamUrl));
      }
    }
    setNkImg('filter.photo', filterPhotoUrl, 'Filter Instagram');
    if (safeUrl(couple.igFilterUrl)) {
      var filterLinks = document.querySelectorAll('#filter a[href]');
      if (filterLinks.length > 0) {
        filterLinks[0].setAttribute('href', safeUrl(couple.igFilterUrl));
      }
    }

    // 12. Gifts (intro, banks, QRIS, physical address)
    if (gifts.intro) setNkText('gifts.text', gifts.intro);
    var giftContainer = document.querySelector('#gifts .inv-gift');
    if (giftContainer) {
      var giftPanel = giftContainer.querySelector('.inv-gift__panel') || giftContainer;
      var allCards = giftPanel.querySelectorAll('.inv-gift__card');
      var bankCardsList = [];
      var shippingCard = null;
      for (var gc = 0; gc < allCards.length; gc++) {
        var cardNode = allCards[gc];
        if (cardNode.querySelector('[data-nk-f="gifts.address"], .inv-gift__address')) {
          shippingCard = cardNode;
        } else if (cardNode.querySelector('[data-nk-f$=".number"], .inv-gift__number')) {
          bankCardsList.push(cardNode);
        }
      }
      if (banks.length > 0) {
        var bankSig = JSON.stringify(banks.map(function (b) { return [b.bankName || '', b.accountNumber || '', b.accountHolder || '']; }));
        if (giftPanel.__jtBankSig !== bankSig) {
          bankCardsList.forEach(function (node) {
            if (node.parentNode) node.parentNode.removeChild(node);
          });
          banks.forEach(function (b) {
            var bc = document.createElement('div');
            bc.className = 'inv-gift__card';
            bc.innerHTML =
              '<span class="inv-gift__bank">' + escapeHtml(b.bankName || 'Bank') + '</span>' +
              '<span class="inv-gift__number">' + escapeHtml(b.accountNumber || '') + '</span>' +
              '<span class="inv-gift__holder">a.n. ' + escapeHtml(b.accountHolder || '') + '</span>' +
              '<button type="button" class="inv-gift__copy" data-inv-copy="" data-inv-copy-text="' +
              escapeHtml(b.accountNumber || '') +
              '" aria-label="Salin nomor ' + escapeHtml(b.bankName || 'rekening') + '"><span>Salin</span></button>';
            if (shippingCard && shippingCard.parentNode === giftPanel) {
              giftPanel.insertBefore(bc, shippingCard);
            } else {
              giftPanel.appendChild(bc);
            }
          });
          giftPanel.__jtBankSig = bankSig;
        }
      }
      if (shippingCard) {
        var shipHolder = shippingCard.querySelector('.inv-gift__holder');
        var shipAddr = shippingCard.querySelector('[data-nk-f="gifts.address"], .inv-gift__address');
        var shipCopy = shippingCard.querySelector('[data-inv-copy-text]');
        if (shipHolder) {
          shipHolder.setAttribute('data-jt-path', 'giftsData.recipientName');
          if (document.activeElement !== shipHolder) {
            shipHolder.textContent = gifts.recipientName || pair || 'Nama Penerima';
          }
        }
        if (shipAddr) {
          shipAddr.setAttribute('data-jt-path', 'giftsData.physicalAddress');
          if (document.activeElement !== shipAddr) {
            shipAddr.textContent = gifts.physicalAddress || (inlineEditEnabled ? 'Klik untuk isi alamat pengiriman kado' : '');
          }
        }
        if (shipCopy && (gifts.recipientName || gifts.physicalAddress)) {
          shipCopy.setAttribute(
            'data-inv-copy-text',
            [gifts.recipientName || pair, gifts.physicalAddress || ''].filter(Boolean).join('\n')
          );
        }
        shippingCard.style.display = (gifts.physicalAddress || inlineEditEnabled) ? '' : 'none';
      } else if (gifts.physicalAddress) {
        setNkText('gifts.address', gifts.physicalAddress);
      }
      var oldQris = document.getElementById('jt-nk-qris');
      if (qrisUrl) {
        if (!oldQris) {
          var qrisDiv = document.createElement('div');
          qrisDiv.id = 'jt-nk-qris';
          qrisDiv.style.cssText = 'text-align:center;margin:1.25rem auto;max-width:240px;';
          qrisDiv.innerHTML =
            '<p style="font-size:12px;opacity:.8;margin-bottom:8px;">Pindai Kode QRIS</p>' +
            '<img src="' +
            escapeHtml(qrisUrl) +
            '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="width:100%;height:auto;border-radius:8px;border:1px solid rgba(0,0,0,.12);">';
          giftContainer.appendChild(qrisDiv);
        } else {
          oldQris.innerHTML =
            '<p style="font-size:12px;opacity:.8;margin-bottom:8px;">Pindai Kode QRIS</p>' +
            '<img src="' +
            escapeHtml(qrisUrl) +
            '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="width:100%;height:auto;border-radius:8px;border:1px solid rgba(0,0,0,.12);">';
        }
      } else if (inlineEditEnabled) {
        if (!oldQris) {
          oldQris = document.createElement('div');
          oldQris.id = 'jt-nk-qris';
          oldQris.style.cssText = 'text-align:center;margin:1.25rem auto;max-width:240px;';
          giftContainer.appendChild(oldQris);
        }
        oldQris.innerHTML =
          '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="padding:14px;border:1.5px dashed rgba(217,119,6,0.85);border-radius:8px;cursor:pointer;font-size:12px;">Klik untuk unggah Gambar QRIS</div>';
      } else if (oldQris && oldQris.parentNode) {
        oldQris.parentNode.removeChild(oldQris);
      }
    }

    // 13. Families (Turut Mengundang)
    if (couple.coHosts) {
      setNkText('families.other', couple.coHosts);
    }

    // 14. Closing photo & texts
    setNkImg('closing.photo', closingUrl, pair || 'Penutup');
    if (couple.closingMessage) setNkText('closing.text', couple.closingMessage);
    if (couple.closingGreeting) setNkText('closing.salam', couple.closingGreeting);

    // 15. Section visibility toggles (two-way for live editing)
    var sectionMap = {
      couple: sec.showCouple,
      stories: sec.showLoveStory,
      countdown: sec.showCountdown,
      events: sec.showEvents,
      gallery: sec.showGallery,
      gifts: sec.showGifts,
      rsvp: sec.showRsvp,
    };
    Object.keys(sectionMap).forEach(function (nkKey) {
      var sEl = document.querySelector('[data-nk-section="' + nkKey + '"]');
      if (!sEl) return;
      sEl.style.display = sectionMap[nkKey] === false ? 'none' : '';
    });

    // 16. Custom music URL if provided (and restore/stop if switched back to preset)
    var customZipAudio = safeUrl(data.musicUrl);
    var hasCustomZipMp3 = Boolean(customZipAudio && !String(data.musicUrl || '').startsWith('preset:'));
    var zipAudioEl = document.querySelector('audio');
    if (zipAudioEl) {
      if (hasCustomZipMp3) {
        if (!zipAudioEl.hasAttribute('data-jt-orig-src')) {
          zipAudioEl.setAttribute('data-jt-orig-src', zipAudioEl.getAttribute('src') || '');
        }
        if (zipAudioEl.getAttribute('src') !== customZipAudio) {
          var wasPlayingZip = !zipAudioEl.paused;
          zipAudioEl.setAttribute('src', customZipAudio);
          if (wasPlayingZip && !recomputeAudioBlocked()) {
            zipAudioEl.play().catch(function () {});
          }
        }
      } else if (zipAudioEl.hasAttribute('data-jt-orig-src')) {
        var origZipSrc = zipAudioEl.getAttribute('data-jt-orig-src') || '';
        if (zipAudioEl.getAttribute('src') !== origZipSrc) {
          zipAudioEl.pause();
          if (origZipSrc) zipAudioEl.setAttribute('src', origZipSrc);
          else zipAudioEl.removeAttribute('src');
        }
      }
    }
    syncMusicPolicy(data);

    // 17. Hook RSVP form submission to PostgreSQL
    var rsvpForm = document.querySelector('#rsvp form');
    if (rsvpForm && !rsvpForm.__jtBound) {
      rsvpForm.__jtBound = true;
      rsvpForm.addEventListener(
        'submit',
        function () {
          var nameInput = rsvpForm.querySelector('input[type="text"], input[name*="name" i]');
          var msgInput = rsvpForm.querySelector('textarea');
          var countInput = rsvpForm.querySelector('input[type="number"], select[name*="guest" i]');
          var statusEl = rsvpForm.querySelector('input[type="radio"]:checked, select[name*="status" i]');
          var gName = nameInput ? String(nameInput.value || '').trim() : '';
          var gMsg = msgInput ? String(msgInput.value || '').trim() : '';
          if (!gName) return;
          var rawStatus = statusEl ? String(statusEl.value || '').toLowerCase() : 'hadir';
          var att = rawStatus.includes('tidak') || rawStatus.includes('berhalangan')
            ? 'tidak_hadir'
            : rawStatus.includes('ragu')
              ? 'ragu'
              : 'hadir';
          postRsvpToServer({
            guestName: gName,
            attendance: att,
            guestCount: att === 'tidak_hadir' ? 0 : Number(countInput && countInput.value) || 1,
            message: gMsg,
          });
        },
        true
      );
    }

    return true;
  }

  function hydrateJtEstateTemplate(data) {
    if (!document.getElementById('cover-gate') || !document.getElementById('sec-hero')) {
      return false;
    }

    var couple = data.coupleData || {};
    var groom = couple.groom || {};
    var bride = couple.bride || {};
    var events = Array.isArray(data.eventsData) ? data.eventsData : [];
    var gallery = Array.isArray(data.gallery) ? data.gallery : [];
    var gifts = data.giftsData || {};
    var banks = Array.isArray(gifts.banks) ? gifts.banks : [];
    var sec = data.sectionConfig || {};
    var firstEvt = events[0] || {};
    var pair =
      (bride.nickname || groom.nickname)
        ? (bride.nickname || '') + (bride.nickname && groom.nickname ? ' & ' : '') + (groom.nickname || '')
        : '';
    var guest = guestParam || 'Tamu Kehormatan';
    var dateLabel = couple.weddingDateLabel || formatIndoDate(firstEvt.date || '') || '';
    var coverUrl = safeUrl(data.coverImageUrl);

    function setById(id, val) {
      if (!val) return;
      var el = document.getElementById(id);
      if (el && document.activeElement !== el && !el.contains(document.activeElement)) {
        el.textContent = val;
      }
    }

    var coupleHtml =
      '<span data-jt-path="coupleData.bride.nickname">' + escapeHtml(bride.nickname || 'Mempelai Wanita') + '</span>' +
      ' &amp; ' +
      '<span data-jt-path="coupleData.groom.nickname">' + escapeHtml(groom.nickname || 'Mempelai Pria') + '</span>';
    ['cover-couple', 'stage-couple', 'medallion-couple', 'closing-couple'].forEach(function (cid) {
      var cel = document.getElementById(cid);
      if (cel && !cel.contains(document.activeElement)) {
        cel.setAttribute('data-jt-structured', '1');
        cel.innerHTML = coupleHtml;
      }
    });
    if (pair) {
      document.title = 'Undangan Pernikahan ' + pair;
    }
    setById('cover-date', dateLabel);
    setById('stage-date', dateLabel);
    setById('cover-guest-name', guest);
    setById('hero-bride-line', bride.nickname || '');
    setById('hero-groom-line', groom.nickname || '');
    setById('quote-text', couple.openingQuote || '');
    setById('quote-src', couple.quoteSource || '');
    setById('closing-msg', couple.closingMessage || '');

    if (coverUrl) {
      var bgImgs = document.querySelectorAll(
        '.jt-cover-estate, .jt-stage-bg, .jt-hero-estate, .jt-savedate-bg'
      );
      for (var i = 0; i < bgImgs.length; i++) {
        bgImgs[i].setAttribute('src', coverUrl);
      }
      var cameo = document.querySelector('.jt-cameo-photo');
      if (cameo) cameo.setAttribute('src', coverUrl);
    }

    var brideImg = document.querySelector('#sec-bride img[alt*="Wanita"], .jt-bf-bride ~ img');
    if (brideImg && safeUrl(bride.photoUrl)) brideImg.setAttribute('src', safeUrl(bride.photoUrl));
    var groomImg = document.querySelector('#sec-groom img[alt*="Pria"], .jt-bf-groom ~ img');
    if (groomImg && safeUrl(groom.photoUrl)) groomImg.setAttribute('src', safeUrl(groom.photoUrl));

    setById('bride-name', bride.fullName || bride.nickname);
    setById('groom-name', groom.fullName || groom.nickname);
    if (bride.fatherName || bride.motherName) {
      setById(
        'bride-parents',
        (bride.childOrder ? bride.childOrder + ' ' : '') +
          [bride.fatherName, bride.motherName].filter(Boolean).join(' & ')
      );
    }
    if (groom.fatherName || groom.motherName) {
      setById(
        'groom-parents',
        (groom.childOrder ? groom.childOrder + ' ' : '') +
          [groom.fatherName, groom.motherName].filter(Boolean).join(' & ')
      );
    }
    if (bride.instagram) {
      var bIgEl = document.getElementById('bride-ig');
      var bHandle = String(bride.instagram).replace(/^@/, '');
      if (bIgEl) {
        bIgEl.textContent = '@' + bHandle;
        if (bIgEl.tagName === 'A') bIgEl.setAttribute('href', 'https://instagram.com/' + bHandle);
      }
    }
    if (groom.instagram) {
      var gIgEl = document.getElementById('groom-ig');
      var gHandle = String(groom.instagram).replace(/^@/, '');
      if (gIgEl) {
        gIgEl.textContent = '@' + gHandle;
        if (gIgEl.tagName === 'A') gIgEl.setAttribute('href', 'https://instagram.com/' + gHandle);
      }
    }

    var evBox = document.getElementById('events-container');
    if (evBox && events.length > 0) {
      evBox.innerHTML = events
        .map(function (ev) {
          var maps = safeUrl(ev.mapsUrl);
          return (
            '<div class="jt-event-card" style="padding:18px;border:1px solid rgba(0,0,0,.12);border-radius:10px;margin-bottom:14px;text-align:center;">' +
            '<h3 style="margin:0 0 6px;">' +
            escapeHtml(ev.title || 'Acara') +
            '</h3>' +
            '<p style="margin:2px 0;font-size:13px;">' +
            escapeHtml(formatIndoDate(ev.date || '')) +
            '</p>' +
            '<p style="margin:2px 0;font-size:13px;opacity:.8;">' +
            escapeHtml((ev.startTime || '') + (ev.endTime ? ' – ' + ev.endTime : '') + ' ' + (ev.timezone || 'WIB')) +
            '</p>' +
            (ev.venueName ? '<p style="margin:8px 0 2px;font-weight:600;">' + escapeHtml(ev.venueName) + '</p>' : '') +
            (ev.address ? '<p style="margin:0;font-size:12px;opacity:.8;">' + escapeHtml(ev.address) + '</p>' : '') +
            (ev.dressCode ? '<p style="margin:6px 0 0;font-size:12px;">Busana: ' + escapeHtml(ev.dressCode) + '</p>' : '') +
            (maps
              ? '<a class="jt-btn-full" style="display:inline-block;margin-top:10px;text-decoration:none;" href="' +
                escapeHtml(maps) +
                '" target="_blank" rel="noopener noreferrer">Buka Google Maps</a>'
              : '') +
            '</div>'
          );
        })
        .join('');
    }

    if (gifts.intro) setById('gift-note', gifts.intro);
    var bankList = document.getElementById('bank-list');
    if (bankList && banks.length > 0) {
      bankList.innerHTML = banks
        .map(function (b) {
          return (
            '<div style="padding:14px;border:1px solid rgba(0,0,0,.12);border-radius:8px;margin-bottom:10px;text-align:center;">' +
            '<p style="margin:0;font-size:12px;opacity:.75;">' +
            escapeHtml(b.bankName || '') +
            '</p>' +
            '<p style="margin:4px 0;font-family:monospace;font-size:17px;font-weight:600;">' +
            escapeHtml(b.accountNumber || '') +
            '</p>' +
            '<p style="margin:0;font-size:12px;">a.n. ' +
            escapeHtml(b.accountHolder || '') +
            '</p>' +
            '</div>'
          );
        })
        .join('');
    }
    var qrisBox = document.getElementById('qris-box');
    if (qrisBox) {
      if (safeUrl(gifts.qrisUrl)) {
        qrisBox.innerHTML =
          '<img src="' +
          escapeHtml(safeUrl(gifts.qrisUrl)) +
          '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="max-width:220px;width:100%;height:auto;margin:0 auto;display:block;border-radius:8px;">';
      } else if (inlineEditEnabled) {
        qrisBox.innerHTML =
          '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="max-width:220px;margin:0 auto;padding:14px;border:1.5px dashed rgba(217,119,6,0.85);border-radius:8px;cursor:pointer;text-align:center;font-size:12px;">Klik untuk unggah Gambar QRIS</div>';
      } else {
        qrisBox.innerHTML = '';
      }
    }
    var shipBox = document.getElementById('shipping-box');
    if (shipBox) {
      if (gifts.physicalAddress || inlineEditEnabled) {
        shipBox.setAttribute('data-jt-structured', '1');
        if (!shipBox.contains(document.activeElement)) {
          shipBox.innerHTML =
            '<p style="font-weight:600;margin:0 0 4px;" data-jt-path="giftsData.recipientName">' +
            escapeHtml(gifts.recipientName || pair || 'Nama Penerima') +
            '</p><p style="margin:0;font-size:13px;" data-jt-path="giftsData.physicalAddress">' +
            escapeHtml(gifts.physicalAddress || (inlineEditEnabled ? 'Klik untuk isi alamat kado fisik' : '')) +
            '</p>';
        }
      } else {
        shipBox.innerHTML = '';
      }
    }

    var validGal = gallery.filter(function (g) {
      return safeUrl(g.imageUrl);
    });
    if (validGal.length > 0) {
      var activeImg = document.getElementById('gal-active-img');
      if (activeImg) activeImg.setAttribute('src', safeUrl(validGal[0].imageUrl));
      setById('gal-caption', validGal[0].caption || '');
      var thumbs = document.getElementById('gal-thumbs');
      if (thumbs) {
        thumbs.__jtGallery = validGal;
        thumbs.innerHTML = validGal
          .map(function (g, idx) {
            return (
              '<button type="button" data-jt-gal-idx="' +
              idx +
              '" style="padding:0;border:1px solid rgba(0,0,0,.15);border-radius:6px;overflow:hidden;cursor:pointer;">' +
              '<img src="' +
              escapeHtml(safeUrl(g.imageUrl)) +
              '" alt="' +
              escapeHtml(g.caption || '') +
              '" style="width:60px;height:60px;object-fit:cover;display:block;"></button>'
            );
          })
          .join('');
        if (!thumbs.__jtBound) {
          thumbs.__jtBound = true;
          thumbs.addEventListener('click', function (e) {
            var btn = e.target && e.target.closest ? e.target.closest('[data-jt-gal-idx]') : null;
            if (!btn) return;
            var list = thumbs.__jtGallery || [];
            var item = list[Number(btn.getAttribute('data-jt-gal-idx'))];
            if (!item) return;
            var aImg = document.getElementById('gal-active-img');
            if (aImg) aImg.setAttribute('src', safeUrl(item.imageUrl));
            setById('gal-caption', item.caption || '');
          });
        }
      }
    }

    var togglePairs = [
      ['sec-bride', sec.showCouple],
      ['sec-groom', sec.showCouple],
      ['sec-date', sec.showCountdown],
      ['sec-events', sec.showEvents],
      ['sec-gallery', sec.showGallery],
      ['sec-gift', sec.showGifts],
      ['sec-rsvp', sec.showRsvp],
      ['sec-wishes', sec.showRsvp],
    ];
    togglePairs.forEach(function (pairItem) {
      var sEl = document.getElementById(pairItem[0]);
      if (!sEl) return;
      sEl.style.display = pairItem[1] === false ? 'none' : '';
    });

    var rsvpForm = document.getElementById('rsvp-form');
    if (rsvpForm && !rsvpForm.__jtBound) {
      rsvpForm.__jtBound = true;
      rsvpForm.addEventListener('submit', function () {
        var rn = document.getElementById('rsvp-name');
        var rg = document.getElementById('rsvp-guests');
        var rs = document.getElementById('rsvp-status');
        if (!rn || !String(rn.value || '').trim()) return;
        var raw = rs ? String(rs.value || '').toLowerCase() : 'hadir';
        var att = raw.includes('tidak') ? 'tidak_hadir' : raw.includes('ragu') ? 'ragu' : 'hadir';
        postRsvpToServer({
          guestName: String(rn.value).trim(),
          attendance: att,
          guestCount: att === 'tidak_hadir' ? 0 : Number(rg && rg.value) || 1,
          message: '',
        });
      });
    }

    var wishForm = document.getElementById('wish-form');
    if (wishForm && !wishForm.__jtBound) {
      wishForm.__jtBound = true;
      wishForm.addEventListener('submit', function () {
        var wn = document.getElementById('wish-name');
        var wm = document.getElementById('wish-msg');
        if (!wn || !String(wn.value || '').trim()) return;
        postRsvpToServer({
          guestName: String(wn.value).trim(),
          attendance: 'hadir',
          guestCount: 1,
          message: wm ? String(wm.value || '').trim() : '',
        });
      });
    }

    return true;
  }

  var activeBridgeInvitation = getCachedInvitation();
  var activeApplyFn = null;
  var inlineEditEnabled = params.get('edit') === '1';
  var isApplyingAutoDom = false;
  var hoverPillEl = null;
  var hoveredImgTarget = null;

  function sanitizeKeyPart(str) {
    var clean = String(str || '')
      .replace(/[^a-zA-Z0-9_.:-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return clean.slice(0, 64) || 'item';
  }

  function injectInlineEditStyles() {
    if (document.getElementById('jt-inline-edit-style')) return;
    var style = document.createElement('style');
    style.id = 'jt-inline-edit-style';
    style.textContent =
      'body.jt-edit-mode [data-jt-path],' +
      'body.jt-edit-mode [data-jt-img-path],' +
      'body.jt-edit-mode [data-jt-bg-path],' +
      'body.jt-edit-mode .jw-block [data-jt-path],' +
      'body.jt-edit-mode .bt-block [data-jt-path],' +
      'body.jt-edit-mode .bl-block [data-jt-path],' +
      'body.jt-edit-mode .sk-block [data-jt-path] {' +
      '  pointer-events: auto !important;' +
      '  user-select: text !important;' +
      '  -webkit-user-select: text !important;' +
      '}' +
      'body.jt-edit-mode [data-jt-path] {' +
      '  cursor: text !important;' +
      '  outline: 1.5px dashed rgba(245, 158, 11, 0.72);' +
      '  outline-offset: 2px;' +
      '  border-radius: 3px;' +
      '  transition: outline-color 0.15s ease, background-color 0.15s ease;' +
      '}' +
      'body.jt-edit-mode [data-jt-path]:hover {' +
      '  outline: 2px dashed rgba(217, 119, 6, 0.95);' +
      '  background-color: rgba(254, 243, 199, 0.18);' +
      '}' +
      'body.jt-edit-mode [data-jt-path][contenteditable="true"]:focus {' +
      '  outline: 2px solid #d97706;' +
      '  background-color: rgba(255, 251, 235, 0.32);' +
      '}' +
      'body.jt-edit-mode [data-jt-img-path] {' +
      '  cursor: pointer !important;' +
      '  outline: 2px dashed rgba(245, 158, 11, 0.85) !important;' +
      '  outline-offset: 2px;' +
      '  transition: outline-color 0.15s ease, filter 0.15s ease;' +
      '}' +
      'body.jt-edit-mode [data-jt-img-path]:hover {' +
      '  outline: 2.5px dashed #d97706 !important;' +
      '  filter: brightness(0.92);' +
      '}' +
      'body.jt-edit-mode [data-jt-bg-path] {' +
      '  cursor: pointer !important;' +
      '  outline: 2px dashed rgba(245, 158, 11, 0.78) !important;' +
      '  outline-offset: -3px;' +
      '  transition: outline-color 0.15s ease;' +
      '}' +
      'body.jt-edit-mode [data-jt-bg-path]:hover {' +
      '  outline: 2.5px dashed #d97706 !important;' +
      '}' +
      '.jt-text-seg { display: inline; }' +
      '#jt-photo-hover-pill {' +
      '  position: fixed;' +
      '  z-index: 2147483640;' +
      '  display: none;' +
      '  align-items: center;' +
      '  gap: 5px;' +
      '  padding: 5px 10px;' +
      '  border-radius: 999px;' +
      '  background: rgba(17, 17, 17, 0.9);' +
      '  color: #fff;' +
      '  border: 1px solid rgba(255, 255, 255, 0.25);' +
      '  font: 600 11px/1 system-ui, -apple-system, sans-serif;' +
      '  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);' +
      '  cursor: pointer;' +
      '  pointer-events: auto;' +
      '}' +
      'body.jt-inspect-mode.jt-inspect-active [data-jt-path],' +
      'body.jt-inspect-mode.jt-inspect-active [data-jt-img-path],' +
      'body.jt-inspect-mode.jt-inspect-active [data-jt-bg-path] {' +
      '  cursor: pointer !important;' +
      '}' +
      '.jt-inspect-hover {' +
      '  outline: 2px dashed #2563eb !important;' +
      '  outline-offset: 2px !important;' +
      '  background-color: rgba(37, 99, 235, 0.08) !important;' +
      '}' +
      '.jt-inspect-selected {' +
      '  outline: 2.5px solid #059669 !important;' +
      '  outline-offset: 2px !important;' +
      '  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.18) !important;' +
      '}' +
      '.jt-inspect-highlight {' +
      '  outline: 3px solid #2563eb !important;' +
      '  outline-offset: 3px !important;' +
      '  background-color: rgba(37, 99, 235, 0.14) !important;' +
      '  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.22) !important;' +
      '  border-radius: 4px;' +
      '}' +
      '#jt-inspect-tooltip {' +
      '  position: fixed;' +
      '  z-index: 2147483647;' +
      '  display: none;' +
      '  pointer-events: none;' +
      '  padding: 4px 8px;' +
      '  border-radius: 5px;' +
      '  background: rgba(17, 24, 39, 0.94);' +
      '  color: #fff;' +
      '  font: 600 11px/1.2 system-ui, -apple-system, sans-serif;' +
      '  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);' +
      '  white-space: nowrap;' +
      '  border: 1px solid rgba(255, 255, 255, 0.18);' +
      '}' +
      '#jt-photo-hover-pill:hover { background: #d97706; }';
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureHoverPill() {
    if (hoverPillEl && document.body && document.body.contains(hoverPillEl)) return hoverPillEl;
    if (!document.body) return null;
    var existing = document.getElementById('jt-photo-hover-pill');
    if (existing) {
      hoverPillEl = existing;
      return existing;
    }
    var pill = document.createElement('button');
    pill.id = 'jt-photo-hover-pill';
    pill.type = 'button';
    pill.textContent = 'Ganti Foto';
    pill.addEventListener(
      'click',
      function (evt) {
        evt.preventDefault();
        evt.stopPropagation();
        if (evt.stopImmediatePropagation) evt.stopImmediatePropagation();
        if (hoveredImgTarget) {
          dispatchPickPhoto(hoveredImgTarget);
        }
      },
      true
    );
    document.body.appendChild(pill);
    hoverPillEl = pill;
    return pill;
  }

  function extractCssBgUrl(el) {
    if (!el || !global.getComputedStyle) return '';
    var bg = global.getComputedStyle(el).backgroundImage || '';
    var m = bg.match(/url\(\s*["']?([^"')]+)["']?\s*\)/i);
    return m && m[1] ? m[1] : '';
  }

  function dispatchPickPhoto(imgEl) {
    if (!imgEl) return;
    var path = imgEl.getAttribute('data-jt-img-path') || imgEl.getAttribute('data-jt-bg-path');
    if (!path) return;
    var label = imgEl.getAttribute('data-jt-img-label') || imgEl.getAttribute('data-jt-bg-label') || 'Ganti Foto';
    var currentUrl =
      imgEl.tagName === 'IMG'
        ? imgEl.getAttribute('src') || ''
        : extractCssBgUrl(imgEl) || imgEl.getAttribute('src') || '';
    try {
      if (global.parent && global.parent !== global) {
        global.parent.postMessage(
          {
            type: 'jigsatech:pick-photo',
            slug: slug,
            path: path,
            currentUrl: currentUrl,
            label: label,
          },
          global.location.origin
        );
      }
    } catch (_err) {
      // Cross-origin fallback ignored
    }
  }

  function buildExactTextEntries(data) {
    var entries = [];
    if (!data) return entries;
    var couple = data.coupleData || {};
    var groom = couple.groom || {};
    var bride = couple.bride || {};
    var events = Array.isArray(data.eventsData) ? data.eventsData : [];
    var stories = Array.isArray(data.loveStory) ? data.loveStory : [];
    var gifts = data.giftsData || {};
    var banks = Array.isArray(gifts.banks) ? gifts.banks : [];

    function push(val, path) {
      if (typeof val !== 'string') return;
      var t = val.trim();
      if (t.length < 2) return;
      entries.push({ text: t, path: path });
    }

    push(groom.fullName, 'coupleData.groom.fullName');
    push(bride.fullName, 'coupleData.bride.fullName');
    push(groom.nickname, 'coupleData.groom.nickname');
    push(bride.nickname, 'coupleData.bride.nickname');
    push(groom.childOrder, 'coupleData.groom.childOrder');
    push(bride.childOrder, 'coupleData.bride.childOrder');
    push(groom.fatherName, 'coupleData.groom.fatherName');
    push(groom.motherName, 'coupleData.groom.motherName');
    push(bride.fatherName, 'coupleData.bride.fatherName');
    push(bride.motherName, 'coupleData.bride.motherName');
    push(couple.greetingText, 'coupleData.greetingText');
    push(couple.heroSubtitle, 'coupleData.heroSubtitle');
    push(couple.weddingDateLabel, 'coupleData.weddingDateLabel');
    push(couple.city, 'coupleData.city');
    push(couple.openingQuote, 'coupleData.openingQuote');
    push(couple.quoteSource, 'coupleData.quoteSource');
    push(couple.closingGreeting, 'coupleData.closingGreeting');
    push(couple.closingMessage, 'coupleData.closingMessage');
    push(couple.coHosts, 'coupleData.coHosts');
    push(couple.dressCodeNote, 'coupleData.dressCodeNote');
    push(gifts.intro, 'giftsData.intro');
    push(gifts.recipientName, 'giftsData.recipientName');
    push(gifts.physicalAddress, 'giftsData.physicalAddress');

    events.forEach(function (ev, i) {
      push(ev.title, 'eventsData.' + i + '.title');
      push(ev.venueName, 'eventsData.' + i + '.venueName');
      push(ev.address, 'eventsData.' + i + '.address');
      push(ev.dressCode, 'eventsData.' + i + '.dressCode');
    });
    stories.forEach(function (st, i) {
      push(st.title, 'loveStory.' + i + '.title');
      push(st.description, 'loveStory.' + i + '.description');
      push(st.year, 'loveStory.' + i + '.year');
    });
    banks.forEach(function (b, i) {
      push(b.bankName, 'giftsData.banks.' + i + '.bankName');
      push(b.accountNumber, 'giftsData.banks.' + i + '.accountNumber');
      push(b.accountHolder, 'giftsData.banks.' + i + '.accountHolder');
    });

    entries.sort(function (a, b) {
      return b.text.length - a.text.length;
    });
    return entries;
  }

  function hasOnlyBrChildren(el) {
    if (!el || !el.children || el.children.length === 0) return false;
    for (var i = 0; i < el.children.length; i++) {
      if (el.children[i].tagName !== 'BR') return false;
    }
    return true;
  }

  function textToHtmlWithBr(str) {
    return escapeHtml(String(str || '')).replace(/\r?\n/g, '<br>');
  }

  function htmlWithBrToText(el) {
    if (!el) return '';
    var parts = [];
    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        parts.push(node.nodeValue || '');
      } else if (node.nodeType === 1) {
        if (node.tagName === 'BR') {
          parts.push('\n');
        } else {
          for (var i = 0; i < node.childNodes.length; i++) {
            walk(node.childNodes[i]);
          }
        }
      }
    }
    walk(el);
    return parts.join('').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  }

  function promoteMixedTextNodes() {
    var containers = document.querySelectorAll(
      'h1, h2, h3, h4, h5, h6, p, blockquote, li, figcaption, div'
    );
    var interactiveSelector =
      '#btn-open, #btn-start, #open-invitation-btn, [data-inv-open], [data-open-btn], [data-modal], .dl-cover__btn, button, [role="button"], a[href], .copy-btn, [data-copy], [data-inv-copy], label';
    var inlineTags = {
      SPAN: 1,
      EM: 1,
      STRONG: 1,
      B: 1,
      I: 1,
      SMALL: 1,
      A: 1,
      U: 1,
      MARK: 1,
      BR: 1,
      TIME: 1,
      SVG: 1,
      IMG: 1,
    };
    for (var i = 0; i < containers.length; i++) {
      var el = containers[i];
      if (!el.children || el.children.length === 0) continue;
      if (hasOnlyBrChildren(el)) continue;
      if (el.closest && el.closest(interactiveSelector)) continue;
      if (el.getAttribute('data-jt-structured') === '1' || el.getAttribute('data-jt-path') || el.getAttribute('data-jt-mixed-checked') === '1') {
        continue;
      }
      if (isSkippedTextElement(el, true)) continue;
      var hasInlineChild = false;
      var hasBlockChild = false;
      for (var ch = 0; ch < el.children.length; ch++) {
        var childTag = String(el.children[ch].tagName || '').toUpperCase();
        if (inlineTags[childTag]) {
          hasInlineChild = true;
        } else {
          hasBlockChild = true;
          break;
        }
      }
      el.setAttribute('data-jt-mixed-checked', '1');
      if (hasBlockChild || !hasInlineChild) continue;
      var childNodes = Array.prototype.slice.call(el.childNodes);
      for (var j = 0; j < childNodes.length; j++) {
        var tn = childNodes[j];
        if (tn.nodeType !== 3) continue;
        var rawVal = tn.nodeValue || '';
        var trimmed = rawVal.trim();
        if (!trimmed || !/[a-zA-Z0-9\u00C0-\u024F\u0600-\u06FF]/.test(trimmed)) continue;
        var leadMatch = rawVal.match(/^(\s*)/);
        var trailMatch = rawVal.match(/(\s*)$/);
        var leadWs = leadMatch ? leadMatch[1] : '';
        var trailWs = trailMatch ? trailMatch[1] : '';
        var seg = document.createElement('span');
        seg.className = 'jt-text-seg';
        seg.textContent = trimmed;
        var frag = document.createDocumentFragment();
        if (leadWs) frag.appendChild(document.createTextNode(leadWs));
        frag.appendChild(seg);
        if (trailWs) frag.appendChild(document.createTextNode(trailWs));
        el.replaceChild(frag, tn);
      }
    }
  }

  function isSkippedTextElement(el, forManualPick) {
    if (!el || !el.closest) return true;
    if (el.id === 'jt-photo-hover-pill' || el.id === 'jt-inspect-tooltip') return true;
    if (
      el.getAttribute('data-jt-structured') === '1' ||
      el.getAttribute('data-jt-auto-names') === '1' ||
      el.getAttribute('data-jt-auto-date') === '1'
    ) {
      return true;
    }
    var hardSkipSelector =
      '#music-btn, .music-btn, [data-nk-music], #jt-photo-hover-pill, #jt-inspect-tooltip, script, style, noscript, svg, input, textarea, select, audio, video';
    if (el.closest(hardSkipSelector)) {
      return true;
    }
    var txt = (el.textContent || '').trim();
    if (!txt || txt.length > 800) return true;
    if (!/[a-zA-Z0-9\u00C0-\u024F\u0600-\u06FF]/.test(txt)) return true;
    // Skip dynamic countdown numeric cells only when inside an actual countdown timer widget
    if (!forManualPick && /^\d{1,4}$/.test(txt)) {
      var inCountdownContainer = Boolean(
        el.closest(
          '#countdown-timer, [data-nk-countdown-end], .countdown-grid, .cd-grid, .countdown-box, .countdown-wrap, .countdown-wrapper, [id*="countdown"], [class*="countdown"]'
        )
      );
      var idCls = String(el.id || '') + ' ' + String(el.className || '');
      var isCountdownCellName =
        /(^|[-_\s])(cd|count|timer)[-_]?(d|h|m|s|day|days|hour|hours|min|mins|sec|secs|hari|jam|menit|detik)([-_\s]|$)/i.test(
          idCls
        ) || /^(d|h|m|s|days|hours|mins|minutes|secs|seconds|hari|jam|menit|detik)$/i.test(String(el.id || ''));
      if (inCountdownContainer || isCountdownCellName) {
        return true;
      }
    }
    return false;
  }

  function isSkippedImageElement(img, forManualPick) {
    if (!img || String(img.tagName || '').toUpperCase() !== 'IMG') return true;
    if (
      img.closest(
        '#jt-photo-hover-pill, #jt-inspect-tooltip, svg, #music-btn, .music-btn, [data-nk-music], [data-inv-copy], .copy-btn, .inv-gift__copy'
      )
    ) {
      return true;
    }
    var src = img.getAttribute('src') || '';
    if (!src && !img.getAttribute('data-jt-img-path')) return true;
    var rect = img.getBoundingClientRect ? img.getBoundingClientRect() : null;
    if (rect && rect.width >= 20 && rect.height >= 20) return false;
    if (forManualPick && rect && rect.width > 0 && rect.height > 0) return false;
    // Skip tiny inline icon/bank-logo images unless explicitly marked with data-nk-f
    if (
      !img.getAttribute('data-nk-f') &&
      /logo|icon/i.test(String(img.className || '')) &&
      !img.closest('#gallery, #qris-box, #jt-nk-qris, #jt-auto-qris')
    ) {
      return true;
    }
    return false;
  }

  function toEmbedVideoUrl(rawUrl) {
    var url = safeUrl(rawUrl);
    if (!url) return '';
    var ytWatch = url.match(/(?:youtube\.com\/watch\?[^#]*v=|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
    if (ytWatch && ytWatch[1]) {
      return 'https://www.youtube.com/embed/' + ytWatch[1];
    }
    var vmMatch = url.match(/vimeo\.com\/(\d+)/);
    if (vmMatch && vmMatch[1] && url.indexOf('player.vimeo.com') === -1) {
      return 'https://player.vimeo.com/video/' + vmMatch[1];
    }
    return url;
  }

  function toEmbedMapUrl(rawUrl) {
    var url = safeUrl(rawUrl);
    if (!url || !/^https?:\/\//i.test(url)) return '';
    try {
      var parsed = new URL(url);
      var host = parsed.hostname.toLowerCase();
      var isGoogleMapsHost =
        host === 'maps.google.com' ||
        host === 'www.google.com' ||
        host === 'google.com' ||
        host.endsWith('.google.com') ||
        host === 'maps.app.goo.gl' ||
        host === 'goo.gl';
      if (!isGoogleMapsHost) return '';
      if (
        parsed.pathname.indexOf('/maps/embed') !== -1 ||
        parsed.searchParams.get('output') === 'embed'
      ) {
        return url;
      }
      var qParam = parsed.searchParams.get('q') || parsed.searchParams.get('query');
      if (qParam) {
        return 'https://maps.google.com/maps?q=' + encodeURIComponent(qParam) + '&output=embed';
      }
      var atMatch = parsed.pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (atMatch && atMatch[1] && atMatch[2]) {
        return 'https://maps.google.com/maps?q=' + encodeURIComponent(atMatch[1] + ',' + atMatch[2]) + '&output=embed';
      }
      var placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
      if (placeMatch && placeMatch[1]) {
        var decodedPlace = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
        return 'https://maps.google.com/maps?q=' + encodeURIComponent(decodedPlace) + '&output=embed';
      }
      return '';
    } catch (_e) {
      return '';
    }
  }

  function resolveStandardPathValue(invData, standardPath) {
    if (!standardPath || typeof standardPath !== 'string') return '';
    if (standardPath === 'guestName') {
      return guestParam || 'Tamu Kehormatan';
    }
    if (!invData || typeof invData !== 'object') return '';
    var parts = standardPath.split('.');
    var cur = invData;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return '';
      var seg = parts[i];
      if (/^\d+$/.test(seg) && Array.isArray(cur)) {
        cur = cur[Number(seg)];
      } else {
        cur = cur[seg];
      }
    }
    if (cur == null || typeof cur === 'object') return '';
    var str = String(cur).trim();
    if (!str) return '';
    if (standardPath.slice(-5) === '.date' && /^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return formatIndoDate(str) || str;
    }
    return str;
  }

  function applySlotMappings(data) {
    if (!data || !data.theme || !data.theme.editableConfig) return;
    var slotMappings = data.theme.editableConfig.slotMappings;
    if (!slotMappings || typeof slotMappings !== 'object') return;

    Object.keys(slotMappings).forEach(function (customKey) {
      var standardPath = slotMappings[customKey];
      if (typeof standardPath !== 'string' || !standardPath.trim()) return;
      standardPath = standardPath.trim();
      var val = resolveStandardPathValue(data, standardPath);

      var textNodes = document.querySelectorAll(
        '[data-jt-auto-key="' + customKey + '"], [data-jt-path="coupleData.customTexts.' + customKey + '"]'
      );
      for (var i = 0; i < textNodes.length; i++) {
        var node = textNodes[i];
        if (!node.getAttribute('data-jt-auto-key')) {
          node.setAttribute('data-jt-auto-key', customKey);
        }
        node.setAttribute('data-jt-mapped-path', standardPath);
        if (standardPath !== 'guestName') {
          node.setAttribute('data-jt-path', standardPath);
        }
        if (val && document.activeElement !== node) {
          if (val.indexOf('\n') !== -1 || hasOnlyBrChildren(node)) {
            var nextHtml = textToHtmlWithBr(val);
            if (node.innerHTML !== nextHtml) node.innerHTML = nextHtml;
          } else if (node.textContent !== val) {
            node.textContent = val;
          }
        }
      }

      var hrefNodes = document.querySelectorAll(
        '[data-jt-href-key="' + customKey + '"], [data-jt-href-path="coupleData.customTexts.' + customKey + '"]'
      );
      var safeHref = safeUrl(val);
      for (var h = 0; h < hrefNodes.length; h++) {
        if (!hrefNodes[h].getAttribute('data-jt-href-key')) {
          hrefNodes[h].setAttribute('data-jt-href-key', customKey);
        }
        hrefNodes[h].setAttribute('data-jt-mapped-path', standardPath);
        if (standardPath !== 'guestName') {
          hrefNodes[h].setAttribute('data-jt-href-path', standardPath);
        }
        if (safeHref && hrefNodes[h].getAttribute('href') !== safeHref) {
          hrefNodes[h].setAttribute('href', safeHref);
        }
      }

      var srcNodes = document.querySelectorAll(
        '[data-jt-src-key="' + customKey + '"], [data-jt-src-path="coupleData.customTexts.' + customKey + '"]'
      );
      for (var s = 0; s < srcNodes.length; s++) {
        if (!srcNodes[s].getAttribute('data-jt-src-key')) {
          srcNodes[s].setAttribute('data-jt-src-key', customKey);
        }
        srcNodes[s].setAttribute('data-jt-mapped-path', standardPath);
        if (standardPath !== 'guestName') {
          srcNodes[s].setAttribute('data-jt-src-path', standardPath);
        }
        if (safeHref) {
          var sTag = String(srcNodes[s].tagName || '').toUpperCase();
          var isMapSlot =
            customKey.indexOf('link_gmaps') === 0 ||
            standardPath.indexOf('mapsUrl') !== -1 ||
            standardPath.indexOf('maps_url') !== -1;
          var targetSrc =
            sTag === 'IFRAME'
              ? isMapSlot
                ? toEmbedMapUrl(safeHref)
                : toEmbedVideoUrl(safeHref)
              : safeHref;
          if (targetSrc && srcNodes[s].getAttribute('src') !== targetSrc) {
            srcNodes[s].setAttribute('src', targetSrc);
          }
        }
      }

      var imgNodes = document.querySelectorAll(
        'img[data-jt-img-key="' + customKey + '"], img[data-jt-img-path="coupleData.customImages.' + customKey + '"]'
      );
      for (var j = 0; j < imgNodes.length; j++) {
        if (!imgNodes[j].getAttribute('data-jt-img-key')) {
          imgNodes[j].setAttribute('data-jt-img-key', customKey);
        }
        imgNodes[j].setAttribute('data-jt-mapped-path', standardPath);
        imgNodes[j].setAttribute('data-jt-img-path', standardPath);
        if (safeHref && imgNodes[j].getAttribute('src') !== safeHref) {
          imgNodes[j].setAttribute('src', safeHref);
        }
      }

      var bgNodes = document.querySelectorAll(
        '[data-jt-bg-key="' + customKey + '"], [data-jt-bg-path="coupleData.customImages.' + customKey + '"]'
      );
      if (bgNodes.length > 0) {
        var quotedUrl = safeHref ? 'url("' + safeHref.replace(/"/g, '%22') + '")' : '';
        for (var b = 0; b < bgNodes.length; b++) {
          if (!bgNodes[b].getAttribute('data-jt-bg-key')) {
            bgNodes[b].setAttribute('data-jt-bg-key', customKey);
          }
          bgNodes[b].setAttribute('data-jt-mapped-path', standardPath);
          bgNodes[b].setAttribute('data-jt-bg-path', standardPath);
          if (quotedUrl && extractCssBgUrl(bgNodes[b]) !== safeHref) {
            bgNodes[b].style.setProperty('background-image', quotedUrl, 'important');
          }
        }
      }
    });
  }

  function applyCustomOverrides(data) {
    if (!data || !data.coupleData) return;
    var customTexts = data.coupleData.customTexts;
    var customImages = data.coupleData.customImages;

    if (customTexts && typeof customTexts === 'object') {
      Object.keys(customTexts).forEach(function (k) {
        var val = customTexts[k];
        if (typeof val !== 'string') return;
        var nodes = document.querySelectorAll(
          '[data-jt-auto-key="' + k + '"], [data-jt-path="coupleData.customTexts.' + k + '"]'
        );
        for (var i = 0; i < nodes.length; i++) {
          var node = nodes[i];
          if (document.activeElement === node) continue;
          if (val.indexOf('\n') !== -1 || hasOnlyBrChildren(node)) {
            var nextHtml = textToHtmlWithBr(val);
            if (node.innerHTML !== nextHtml) node.innerHTML = nextHtml;
          } else if (node.textContent !== val) {
            node.textContent = val;
          }
        }
        var nextHref = safeUrl(val);
        if (nextHref) {
          var hrefNodes = document.querySelectorAll(
            '[data-jt-href-key="' + k + '"], [data-jt-href-path="coupleData.customTexts.' + k + '"]'
          );
          for (var h = 0; h < hrefNodes.length; h++) {
            if (hrefNodes[h].getAttribute('href') !== nextHref) {
              hrefNodes[h].setAttribute('href', nextHref);
            }
          }
          var srcNodes = document.querySelectorAll(
            '[data-jt-src-key="' + k + '"], [data-jt-src-path="coupleData.customTexts.' + k + '"]'
          );
          for (var s = 0; s < srcNodes.length; s++) {
            var tag = String(srcNodes[s].tagName || '').toUpperCase();
            var isMapKey = k.indexOf('link_gmaps') === 0 || k.indexOf('maps_url') !== -1;
            var targetSrc =
              tag === 'IFRAME'
                ? isMapKey
                  ? toEmbedMapUrl(nextHref)
                  : toEmbedVideoUrl(nextHref)
                : nextHref;
            if (targetSrc && srcNodes[s].getAttribute('src') !== targetSrc) {
              srcNodes[s].setAttribute('src', targetSrc);
              if (tag === 'SOURCE' && srcNodes[s].parentElement && srcNodes[s].parentElement.load) {
                try { srcNodes[s].parentElement.load(); } catch (_ve) {}
              }
            }
          }
        }
      });
    }

    if (customImages && typeof customImages === 'object') {
      Object.keys(customImages).forEach(function (k) {
        var url = safeUrl(customImages[k]);
        if (!url) return;
        var imgs = document.querySelectorAll(
          'img[data-jt-img-key="' + k + '"], img[data-jt-img-path="coupleData.customImages.' + k + '"]'
        );
        for (var j = 0; j < imgs.length; j++) {
          if (imgs[j].getAttribute('src') !== url) {
            imgs[j].setAttribute('src', url);
          }
        }
        var bgEls = document.querySelectorAll(
          '[data-jt-bg-key="' + k + '"], [data-jt-bg-path="coupleData.customImages.' + k + '"]'
        );
        var quotedUrl = 'url("' + url.replace(/"/g, '%22') + '")';
        for (var b = 0; b < bgEls.length; b++) {
          if (extractCssBgUrl(bgEls[b]) !== url) {
            bgEls[b].style.setProperty('background-image', quotedUrl, 'important');
          }
        }
      });
    }
  }

  function tagEditableNodesByData(data) {
    if (!document.body || isApplyingAutoDom) return;
    isApplyingAutoDom = true;
    try {
      var effectiveData = data || activeBridgeInvitation || {};
      var couple = effectiveData.coupleData || {};
      var groom = couple.groom || {};
      var bride = couple.bride || {};
      var gifts = effectiveData.giftsData || {};
      var galleryList = Array.isArray(effectiveData.gallery) ? effectiveData.gallery : [];
      var storyList = Array.isArray(effectiveData.loveStory) ? effectiveData.loveStory : [];

      promoteMixedTextNodes();

      // Pass 1A: Known jt-* estate IDs
      var idMap = {
        'hero-bride-line': 'coupleData.bride.nickname',
        'hero-groom-line': 'coupleData.groom.nickname',
        'bride-name': 'coupleData.bride.fullName',
        'groom-name': 'coupleData.groom.fullName',
        'cover-date': 'coupleData.weddingDateLabel',
        'stage-date': 'coupleData.weddingDateLabel',
        'quote-text': 'coupleData.openingQuote',
        'quote-src': 'coupleData.quoteSource',
        'closing-msg': 'coupleData.closingMessage',
      };
      Object.keys(idMap).forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.setAttribute('data-jt-path', idMap[id]);
      });

      // Pass 1B: Known [data-jigsatech="..."] attributes
      var dsMap = {
        'groom-nickname': 'coupleData.groom.nickname',
        'groom-fullname': 'coupleData.groom.fullName',
        'bride-nickname': 'coupleData.bride.nickname',
        'bride-fullname': 'coupleData.bride.fullName',
        'wedding-date': 'coupleData.weddingDateLabel',
        city: 'coupleData.city',
        quote: 'coupleData.openingQuote',
        'quote-source': 'coupleData.quoteSource',
      };
      Object.keys(dsMap).forEach(function (key) {
        var nodes = document.querySelectorAll('[data-jigsatech="' + key + '"]');
        for (var i = 0; i < nodes.length; i++) {
          nodes[i].setAttribute('data-jt-path', dsMap[key]);
        }
      });

      // Pass 1C: Known NikahKit text fields ([data-nk-f])
      var nkTextMap = {
        'cover.kicker': 'coupleData.greetingText',
        'opening.greeting': 'coupleData.greetingText',
        'opening.text': 'coupleData.heroSubtitle',
        'quote.text': 'coupleData.openingQuote',
        'quote.translation': 'coupleData.openingQuote',
        'quote.source': 'coupleData.quoteSource',
        'bride.nickname': 'coupleData.bride.nickname',
        'bride.fullName': 'coupleData.bride.fullName',
        'groom.nickname': 'coupleData.groom.nickname',
        'groom.fullName': 'coupleData.groom.fullName',
        'dresscode.text': 'coupleData.dressCodeNote',
        'gifts.text': 'giftsData.intro',
        'gifts.address': 'giftsData.physicalAddress',
        'families.other': 'coupleData.coHosts',
        'closing.text': 'coupleData.closingMessage',
        'closing.salam': 'coupleData.closingGreeting',
      };
      Object.keys(nkTextMap).forEach(function (nkKey) {
        var nodes = document.querySelectorAll('[data-nk-f="' + nkKey + '"]');
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i].tagName !== 'IMG' && !isSkippedTextElement(nodes[i])) {
            nodes[i].setAttribute('data-jt-path', nkTextMap[nkKey]);
          }
        }
      });

      // Pass 1D: Exact text match on leaf & <br>-only text elements
      var entries = buildExactTextEntries(effectiveData);
      var candidates = document.querySelectorAll(
        'h1, h2, h3, h4, h5, h6, p, span, blockquote, cite, em, strong, b, i, u, mark, time, label, address, figcaption, small, li, td, th, dt, dd, div, a, button'
      );
      if (entries.length > 0) {
        for (var c = 0; c < candidates.length; c++) {
          var el = candidates[c];
          if (el.children && el.children.length > 0 && !hasOnlyBrChildren(el)) continue;
          if (el.getAttribute('data-jt-path') || el.getAttribute('data-jt-auto-key')) continue;
          if (isSkippedTextElement(el)) continue;
          var txt = (el.textContent || '').trim();
          for (var e = 0; e < entries.length; e++) {
            if (txt === entries[e].text) {
              el.setAttribute('data-jt-path', entries[e].path);
              break;
            }
          }
        }
      }

      // Pass 2: Universal leaf & <br>-only text nodes -> deterministic coupleData.customTexts.<key>
      var usedTextKeys = {};
      var preTagged = document.querySelectorAll('[data-jt-auto-key]');
      for (var pt = 0; pt < preTagged.length; pt++) {
        usedTextKeys[preTagged[pt].getAttribute('data-jt-auto-key')] = true;
      }
      var scopeCounts = {};
      for (var c2 = 0; c2 < candidates.length; c2++) {
        var cel = candidates[c2];
        if (cel.children && cel.children.length > 0 && !hasOnlyBrChildren(cel)) continue;
        if (cel.getAttribute('data-jt-path')) continue;
        if (isSkippedTextElement(cel)) continue;

        var autoKey = cel.getAttribute('data-jt-auto-key');
        if (!autoKey) {
          var nkf = cel.getAttribute('data-nk-f');
          var baseKey;
          if (nkf) {
            baseKey = 'nk_' + sanitizeKeyPart(nkf);
          } else if (cel.id) {
            baseKey = 'id_' + sanitizeKeyPart(cel.id);
          } else {
            var sec = cel.closest('section[id], header[id], footer[id], div[id], main');
            var scope = sec && sec.id ? sanitizeKeyPart(sec.id) : 'root';
            scopeCounts[scope] = (scopeCounts[scope] || 0) + 1;
            baseKey = 'txt_' + scope + '_' + scopeCounts[scope];
          }
          autoKey = baseKey;
          var suffix = 2;
          while (usedTextKeys[autoKey]) {
            autoKey = baseKey + '_' + suffix++;
          }
          usedTextKeys[autoKey] = true;
          cel.setAttribute('data-jt-auto-key', autoKey);
        }
        cel.setAttribute('data-jt-path', 'coupleData.customTexts.' + autoKey);
      }

      // Pass 3: Universal <img> tagging (known couple/cover/gallery/qris paths + customImages fallback)
      var allImgs = document.querySelectorAll('img');
      var usedImgKeys = {};
      var preTaggedImgs = document.querySelectorAll('img[data-jt-img-key], [data-jt-bg-key]');
      for (var pti = 0; pti < preTaggedImgs.length; pti++) {
        var pk = preTaggedImgs[pti].getAttribute('data-jt-img-key') || preTaggedImgs[pti].getAttribute('data-jt-bg-key');
        if (pk) usedImgKeys[pk] = true;
      }
      var imgScopeCounts = {};
      var editorialAvIdx = 0;

      for (var ii = 0; ii < allImgs.length; ii++) {
        var img = allImgs[ii];
        if (isSkippedImageElement(img)) continue;

        var existingImgPath = img.getAttribute('data-jt-img-path');
        if (existingImgPath && existingImgPath.indexOf('coupleData.customImages.') !== 0) {
          continue;
        }

        var imgSrc = img.getAttribute('src') || '';
        var nkField =
          img.getAttribute('data-nk-f') ||
          (img.closest('[data-nk-f]') ? img.closest('[data-nk-f]').getAttribute('data-nk-f') : '');
        var resolvedPath = '';
        var resolvedLabel = '';

        if (
          nkField === 'cover.photo' ||
          img.closest('.hero-editorial__art, .arch-art') ||
          /\b(jt-cover-estate|jt-stage-bg|jt-hero-estate|jt-cameo-photo)\b/.test(img.className || '') ||
          (safeUrl(effectiveData.coverImageUrl) &&
            imgSrc === safeUrl(effectiveData.coverImageUrl) &&
            !img.closest('#gallery, .jw-gallery-grid, .bt-gallery-grid, .bl-gallery-grid, .sk-gallery-grid, .hm-gallery-grid, .mc-gallery-grid, .ls-gallery-grid'))
        ) {
          resolvedPath = 'coverImageUrl';
          resolvedLabel = 'Foto Sampul / Hero';
        } else if (
          nkField === 'bride.photo' ||
          img.closest('#sec-bride') ||
          (safeUrl(bride.photoUrl) && imgSrc === safeUrl(bride.photoUrl))
        ) {
          resolvedPath = 'coupleData.bride.photoUrl';
          resolvedLabel = 'Foto Mempelai Wanita';
        } else if (
          nkField === 'groom.photo' ||
          img.closest('#sec-groom') ||
          (safeUrl(groom.photoUrl) && imgSrc === safeUrl(groom.photoUrl))
        ) {
          resolvedPath = 'coupleData.groom.photoUrl';
          resolvedLabel = 'Foto Mempelai Pria';
        } else if (
          img.closest('#couple') &&
          (/\bjt-profile-photo\b/.test(img.className || '') || img.closest('.profile-card, .person-card__arch'))
        ) {
          resolvedPath = editorialAvIdx === 0 ? 'coupleData.bride.photoUrl' : 'coupleData.groom.photoUrl';
          resolvedLabel = editorialAvIdx === 0 ? 'Foto Mempelai Wanita' : 'Foto Mempelai Pria';
          editorialAvIdx++;
        } else if (
          nkField === 'closing.photo' ||
          (safeUrl(couple.closingPhotoUrl) && imgSrc === safeUrl(couple.closingPhotoUrl))
        ) {
          resolvedPath = 'coupleData.closingPhotoUrl';
          resolvedLabel = 'Foto Penutup';
        } else if (
          nkField === 'live.photo' ||
          (safeUrl(couple.liveStreamPhotoUrl) && imgSrc === safeUrl(couple.liveStreamPhotoUrl))
        ) {
          resolvedPath = 'coupleData.liveStreamPhotoUrl';
          resolvedLabel = 'Foto Live Streaming';
        } else if (
          nkField === 'filter.photo' ||
          (safeUrl(couple.igFilterPhotoUrl) && imgSrc === safeUrl(couple.igFilterPhotoUrl))
        ) {
          resolvedPath = 'coupleData.igFilterPhotoUrl';
          resolvedLabel = 'Foto Filter IG';
        } else if (
          img.closest('#jt-nk-qris, #jt-auto-qris, #qris-box, #qris-card') ||
          /qris/i.test(img.alt || '') ||
          (safeUrl(gifts.qrisUrl) && imgSrc === safeUrl(gifts.qrisUrl))
        ) {
          resolvedPath = 'giftsData.qrisUrl';
          resolvedLabel = 'Gambar QRIS';
        } else if (img.closest('.inv-story__item')) {
          var stItem = img.closest('.inv-story__item');
          var stSiblings = img.closest('.inv-story__list')
            ? img.closest('.inv-story__list').querySelectorAll('.inv-story__item')
            : [];
          var stIdx = Array.prototype.indexOf.call(stSiblings, stItem);
          if (stIdx >= 0 && stIdx < storyList.length) {
            resolvedPath = 'loveStory.' + stIdx + '.photoUrl';
            resolvedLabel = 'Foto Kisah Cinta ' + (stIdx + 1);
          }
        } else if (
          img.closest(
            '#gallery, #sec-gallery, .editorial-gallery, .nk-gallery, #gallery-grid, .jw-gallery-grid, .bt-gallery-grid, .bl-gallery-grid, .sk-gallery-grid, .hm-gallery-grid, .mc-gallery-grid, .ls-gallery-grid, [data-gal-idx]'
          )
        ) {
          var gCard = img.closest('[data-gal-idx]');
          var gIdx = gCard ? Number(gCard.getAttribute('data-gal-idx')) : -1;
          if (isNaN(gIdx) || gIdx < 0) {
            gIdx = -1;
            for (var gi = 0; gi < galleryList.length; gi++) {
              if (safeUrl(galleryList[gi].imageUrl) === imgSrc) {
                gIdx = gi;
                break;
              }
            }
          }
          if (gIdx === -1) {
            var galHost = img.closest(
              '#gallery, #sec-gallery, .editorial-gallery, .nk-gallery, #gallery-grid, .jw-gallery-grid, .bt-gallery-grid, .bl-gallery-grid, .sk-gallery-grid, .hm-gallery-grid, .mc-gallery-grid, .ls-gallery-grid'
            );
            var galImgs = galHost ? galHost.querySelectorAll('img:not(#gal-active-img)') : [];
            var domIdx = Array.prototype.indexOf.call(galImgs, img);
            if (domIdx >= 0 && domIdx < galleryList.length) {
              gIdx = domIdx;
            }
          }
          if (gIdx >= 0) {
            resolvedPath = 'gallery.' + gIdx + '.imageUrl';
            resolvedLabel = 'Foto Galeri ' + (gIdx + 1);
          }
        }

        if (!resolvedPath) {
          var imgKey = img.getAttribute('data-jt-img-key');
          if (!imgKey) {
            var baseImgKey;
            if (nkField) {
              baseImgKey = 'nk_' + sanitizeKeyPart(nkField);
            } else if (img.id) {
              baseImgKey = 'id_' + sanitizeKeyPart(img.id);
            } else {
              var iSec = img.closest('section[id], header[id], footer[id], div[id], main');
              var iScope = iSec && iSec.id ? sanitizeKeyPart(iSec.id) : 'root';
              imgScopeCounts[iScope] = (imgScopeCounts[iScope] || 0) + 1;
              baseImgKey = 'img_' + iScope + '_' + imgScopeCounts[iScope];
            }
            imgKey = baseImgKey;
            var iSuf = 2;
            while (usedImgKeys[imgKey]) {
              imgKey = baseImgKey + '_' + iSuf++;
            }
            usedImgKeys[imgKey] = true;
            img.setAttribute('data-jt-img-key', imgKey);
          }
          resolvedPath = 'coupleData.customImages.' + imgKey;
          resolvedLabel = img.alt ? 'Foto: ' + String(img.alt).slice(0, 40) : 'Foto Template';
        }

        img.setAttribute('data-jt-img-path', resolvedPath);
        img.setAttribute('data-jt-img-label', resolvedLabel);
      }

      // Pass 3B: CSS background-image photo containers (common in custom uploaded ZIP templates)
      if (global.getComputedStyle) {
        var bgCandidates = document.querySelectorAll(
          'section, header, footer, main, article, aside, figure, div, a, span'
        );
        var bgScopeCounts = {};
        for (var bi = 0; bi < bgCandidates.length; bi++) {
          var bel = bgCandidates[bi];
          if (bel === document.body || bel === document.documentElement) continue;
          if (bel.id === 'jt-photo-hover-pill') continue;
          if (bel.getAttribute('data-jt-path') || bel.getAttribute('data-jt-img-path') || bel.getAttribute('data-jt-bg-path')) {
            continue;
          }
          if (bel.closest('button, [role="button"], #music-btn, .music-btn, [data-nk-music], .dl-cover__bg, .dl-cover__btn, svg')) {
            continue;
          }
          var bcs = global.getComputedStyle(bel);
          if (!bcs || bcs.display === 'none' || bcs.visibility === 'hidden') continue;
          if (!bcs.backgroundImage || bcs.backgroundImage === 'none' || bcs.backgroundImage.indexOf('url(') === -1) {
            continue;
          }
          var rawBgUrl = extractCssBgUrl(bel);
          if (!rawBgUrl || /^data:image\/svg\+xml/i.test(rawBgUrl)) continue;
          var brect = bel.getBoundingClientRect();
          if (brect.width < 36 || brect.height < 36) continue;

          var bgKey = bel.getAttribute('data-jt-bg-key');
          if (!bgKey) {
            var baseBgKey = bel.id
              ? 'bg_id_' + sanitizeKeyPart(bel.id)
              : (function () {
                  var bSec = bel.closest('section[id], header[id], footer[id], div[id], main');
                  var bScope = bSec && bSec.id ? sanitizeKeyPart(bSec.id) : 'root';
                  bgScopeCounts[bScope] = (bgScopeCounts[bScope] || 0) + 1;
                  return 'bg_' + bScope + '_' + bgScopeCounts[bScope];
                })();
            bgKey = baseBgKey;
            var bSuf = 2;
            while (usedImgKeys[bgKey]) {
              bgKey = baseBgKey + '_' + bSuf++;
            }
            usedImgKeys[bgKey] = true;
            bel.setAttribute('data-jt-bg-key', bgKey);
          }
          bel.setAttribute('data-jt-bg-path', 'coupleData.customImages.' + bgKey);
          bel.setAttribute('data-jt-bg-label', 'Ganti Foto Latar');
        }
      }

      // Pass 3C: Editable Google Maps links, Google Maps iframe embeds & Video embeds
      var mapLinks = document.querySelectorAll(
        'a[href*="google.com/maps"], a[href*="maps.app.goo.gl"], a[href*="goo.gl/maps"]'
      );
      var mapSlotIndex = 0;
      for (var mi = 0; mi < mapLinks.length && mapSlotIndex < 6; mi++) {
        mapSlotIndex++;
        var linkKey = 'link_gmaps_' + mapSlotIndex;
        if (!mapLinks[mi].getAttribute('data-jt-href-key')) {
          mapLinks[mi].setAttribute('data-jt-href-key', linkKey);
        }
        if (!mapLinks[mi].getAttribute('data-jt-href-path')) {
          mapLinks[mi].setAttribute('data-jt-href-path', 'coupleData.customTexts.' + linkKey);
          mapLinks[mi].setAttribute(
            'data-jt-href-label',
            mi === 0 ? 'Link Google Maps' : 'Link Google Maps #' + (mi + 1)
          );
        }
      }
      var mapIframes = document.querySelectorAll(
        'iframe[src*="google.com/maps"], iframe[src*="maps.google.com"]'
      );
      for (var mei = 0; mei < mapIframes.length && mapSlotIndex < 10; mei++) {
        mapSlotIndex++;
        var mapEmbedKey = 'link_gmaps_' + mapSlotIndex;
        if (!mapIframes[mei].getAttribute('data-jt-src-key')) {
          mapIframes[mei].setAttribute('data-jt-src-key', mapEmbedKey);
        }
        if (!mapIframes[mei].getAttribute('data-jt-src-path')) {
          mapIframes[mei].setAttribute('data-jt-src-path', 'coupleData.customTexts.' + mapEmbedKey);
          mapIframes[mei].setAttribute(
            'data-jt-src-label',
            mei === 0 ? 'Embed Peta Google Maps' : 'Embed Peta Google Maps #' + (mei + 1)
          );
        }
      }
      var vidEls = document.querySelectorAll(
        'iframe[src*="youtube.com"], iframe[src*="youtu.be"], iframe[src*="vimeo.com"], video[src], video source[src]'
      );
      for (var vi = 0; vi < vidEls.length && vi < 4; vi++) {
        var vidKey = 'link_video_' + (vi + 1);
        if (!vidEls[vi].getAttribute('data-jt-src-key')) {
          vidEls[vi].setAttribute('data-jt-src-key', vidKey);
        }
        if (!vidEls[vi].getAttribute('data-jt-src-path')) {
          vidEls[vi].setAttribute('data-jt-src-path', 'coupleData.customTexts.' + vidKey);
          vidEls[vi].setAttribute(
            'data-jt-src-label',
            vi === 0 ? 'Link Video / YouTube' : 'Link Video #' + (vi + 1)
          );
        }
      }

      applySlotMappings(effectiveData);
      applyCustomOverrides(effectiveData);
    } finally {
      isApplyingAutoDom = false;
    }
  }

  function applyEditModeClass(enabled) {
    inlineEditEnabled = Boolean(enabled);
    injectInlineEditStyles();
    if (!document.body) return;
    if (inlineEditEnabled) {
      document.body.classList.add('jt-edit-mode');
      tagEditableNodesByData(activeBridgeInvitation || inv);
    } else {
      document.body.classList.remove('jt-edit-mode');
      if (hoverPillEl) hoverPillEl.style.display = 'none';
      hoveredImgTarget = null;
    }
  }

  function isElementVisuallyVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (!el.classList) return false;
    if (
      el.classList.contains('is-hidden') ||
      el.classList.contains('hm-hidden') ||
      el.classList.contains('mc-hidden') ||
      el.classList.contains('ls-hidden')
    ) {
      return false;
    }
    var cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      if (global.getComputedStyle) {
        var st = global.getComputedStyle(cur);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.08) {
          return false;
        }
      }
      cur = cur.parentElement;
    }
    return true;
  }

  function resolveEditableAtPoint(clientX, clientY, allowBgFallback) {
    var stack =
      typeof document.elementsFromPoint === 'function'
        ? document.elementsFromPoint(clientX, clientY)
        : [];
    var imgMatch = null;
    var textMatch = null;
    var bgMatch = null;

    for (var i = 0; i < stack.length; i++) {
      var el = stack[i];
      if (!el || el === document.body || el === document.documentElement) continue;
      if (el.id === 'jt-photo-hover-pill') continue;
      if (!isElementVisuallyVisible(el)) continue;

      var directImg = el.closest ? el.closest('[data-jt-img-path]') : null;
      var directText = el.closest ? el.closest('[data-jt-path]') : null;
      var directBg = el.closest ? el.closest('[data-jt-bg-path]') : null;

      // Let interactive template UI controls work normally unless the control wraps a photo/text
      var uiBtn = el.closest
        ? el.closest(
            '#btn-open, #btn-start, #open-invitation-btn, [data-inv-open], [data-open-btn], [data-modal], .dl-cover__btn, .pw__titik, [data-chapter-pct], [data-inv-copy], [data-copy], .copy-btn, #music-btn, .music-btn, [data-nk-music], .tab-btn, [id*="close"], [class*="close"], button, [role="button"]'
          )
        : null;
      if (uiBtn && !directImg && !directText) {
        return { kind: null, el: null };
      }

      if (directText && !textMatch) textMatch = { kind: 'text', el: directText };
      if (directImg && !imgMatch) imgMatch = { kind: 'img', el: directImg };
      if (directBg && !bgMatch) bgMatch = { kind: 'bg', el: directBg };

      if (textMatch) return textMatch;
      if (imgMatch) return imgMatch;
    }

    if (allowBgFallback && bgMatch) return bgMatch;
    return { kind: null, el: null };
  }

  function installInlineEditBridge() {
    injectInlineEditStyles();
    applyEditModeClass(inlineEditEnabled);

    function emitInlinePatch(path, nextText) {
      try {
        if (global.parent && global.parent !== global) {
          global.parent.postMessage(
            {
              type: 'jigsatech:inline-patch',
              slug: slug,
              path: path,
              value: nextText,
            },
            global.location.origin
          );
        }
      } catch (_err) {
        // Cross-origin fallback ignored
      }
    }

    // Capture-phase click handler using elementsFromPoint so cover scrims & SVGs never block editing
    document.addEventListener(
      'click',
      function (evt) {
        if (!inlineEditEnabled) return;
        var resolved = resolveEditableAtPoint(evt.clientX, evt.clientY, true);
        var imgTarget =
          resolved.kind === 'img' || resolved.kind === 'bg'
            ? resolved.el
            : evt.target && evt.target.closest
              ? evt.target.closest('[data-jt-img-path]')
              : null;

        if (imgTarget && resolved.kind !== 'text') {
          evt.preventDefault();
          evt.stopPropagation();
          if (evt.stopImmediatePropagation) evt.stopImmediatePropagation();
          dispatchPickPhoto(imgTarget);
          return;
        }

        var target =
          resolved.kind === 'text'
            ? resolved.el
            : evt.target && evt.target.closest
              ? evt.target.closest('[data-jt-path]')
              : null;
        if (!target) return;
        evt.preventDefault();
        evt.stopPropagation();
        if (evt.stopImmediatePropagation) evt.stopImmediatePropagation();

        var path = target.getAttribute('data-jt-path');
        if (!path || target.getAttribute('contenteditable') === 'true') return;
        var isMultilineBr = hasOnlyBrChildren(target);
        var origText = isMultilineBr
          ? htmlWithBrToText(target)
          : (target.textContent || '').replace(/\u00a0/g, ' ').trim();
        var wrappedSmartQuotes =
          path === 'coupleData.openingQuote' && /^[\u201C"][\s\S]*[\u201D"]$/.test(origText);
        var lastEmitted = origText;
        var inputTimer = null;

        target.setAttribute('contenteditable', 'true');
        target.setAttribute('spellcheck', 'false');
        target.focus();

        function normalizeEditedValue() {
          var v = isMultilineBr
            ? htmlWithBrToText(target)
            : (target.textContent || '').replace(/\u00a0/g, ' ').trim();
          if (wrappedSmartQuotes && v.length >= 2) {
            v = v.replace(/^[\u201C"]\s*/, '').replace(/\s*[\u201D"]$/, '').trim();
          }
          return v;
        }

        var onInput = function () {
          if (inputTimer) global.clearTimeout(inputTimer);
          inputTimer = global.setTimeout(function () {
            var valNow = normalizeEditedValue();
            if (valNow !== lastEmitted) {
              lastEmitted = valNow;
              emitInlinePatch(path, valNow);
            }
          }, 160);
        };

        var onKey = function (kEvt) {
          kEvt.stopPropagation();
          if (kEvt.key === 'Enter' && !kEvt.shiftKey && !isMultilineBr && origText.length < 100) {
            kEvt.preventDefault();
            target.blur();
          } else if (kEvt.key === 'Escape') {
            kEvt.preventDefault();
            if (isMultilineBr) {
              target.innerHTML = textToHtmlWithBr(origText);
            } else {
              target.textContent = origText;
            }
            target.blur();
          }
        };

        var onBlur = function () {
          if (inputTimer) {
            global.clearTimeout(inputTimer);
            inputTimer = null;
          }
          target.removeEventListener('input', onInput);
          target.removeEventListener('keydown', onKey);
          target.removeEventListener('blur', onBlur);
          target.removeAttribute('contenteditable');
          var nextText = normalizeEditedValue();
          var origClean = wrappedSmartQuotes
            ? origText.replace(/^[\u201C"]\s*/, '').replace(/\s*[\u201D"]$/, '').trim()
            : origText;
          if (nextText !== origClean && nextText !== lastEmitted) {
            emitInlinePatch(path, nextText);
          }
        };

        target.addEventListener('input', onInput);
        target.addEventListener('keydown', onKey);
        target.addEventListener('blur', onBlur);
      },
      true
    );

    // Lightweight floating "Ganti Foto" hover pill (works across <img> and CSS background-image)
    document.addEventListener(
      'mousemove',
      function (evt) {
        if (!inlineEditEnabled) return;
        var target = evt.target;
        if (hoverPillEl && target === hoverPillEl) return;
        var resolved = resolveEditableAtPoint(evt.clientX, evt.clientY, true);
        var imgTarget =
          resolved.kind === 'img' || resolved.kind === 'bg' ? resolved.el : null;
        var pill = ensureHoverPill();
        if (!pill) return;
        if (!imgTarget) {
          pill.style.display = 'none';
          hoveredImgTarget = null;
          return;
        }
        hoveredImgTarget = imgTarget;
        var rect = imgTarget.getBoundingClientRect();
        if (rect.width < 20 || rect.height < 20) {
          pill.style.display = 'none';
          return;
        }
        var labelText =
          imgTarget.getAttribute('data-jt-img-label') ||
          imgTarget.getAttribute('data-jt-bg-label') ||
          'Ganti Foto';
        pill.textContent = labelText.length > 24 ? 'Ganti Foto' : labelText;
        pill.style.display = 'inline-flex';
        pill.style.top = Math.max(8, Math.min(global.innerHeight - 36, rect.top + 8)) + 'px';
        pill.style.left = Math.max(8, Math.min(global.innerWidth - 130, rect.left + 8)) + 'px';
      },
      true
    );

    global.addEventListener(
      'scroll',
      function () {
        if (hoverPillEl) hoverPillEl.style.display = 'none';
      },
      true
    );

    function syncLiveSnapshotVariables(nextData) {
      inv = nextData;
      couple = nextData.coupleData || {};
      groom = couple.groom || {};
      bride = couple.bride || {};
      events = Array.isArray(nextData.eventsData) ? nextData.eventsData : [];
      story = Array.isArray(nextData.loveStory) ? nextData.loveStory : [];
      gifts = nextData.giftsData || {};
      banks = Array.isArray(gifts.banks) ? gifts.banks : [];
      gallery = Array.isArray(nextData.gallery) ? nextData.gallery : [];
      rsvps = Array.isArray(nextData.rsvps) ? nextData.rsvps : [];
      groomShort = groom.nickname || 'Mempelai Pria';
      brideShort = bride.nickname || 'Mempelai Wanita';
      coupleShort = groomShort + ' & ' + brideShort;
    }

    function applyLiveFieldDiff(prevData, nextData) {
      if (!prevData || !nextData) return;
      var prevMap = {};
      var nextMap = {};

      function collect(d, out) {
        var c = d.coupleData || {};
        var g = c.groom || {};
        var b = c.bride || {};
        var evs = Array.isArray(d.eventsData) ? d.eventsData : [];
        var sts = Array.isArray(d.loveStory) ? d.loveStory : [];
        var gf = d.giftsData || {};
        var bks = Array.isArray(gf.banks) ? gf.banks : [];
        var ct = c.customTexts && typeof c.customTexts === 'object' ? c.customTexts : {};
        out['coupleData.groom.nickname'] = String(g.nickname || '');
        out['coupleData.groom.fullName'] = String(g.fullName || '');
        out['coupleData.groom.childOrder'] = String(g.childOrder || '');
        out['coupleData.groom.fatherName'] = String(g.fatherName || '');
        out['coupleData.groom.motherName'] = String(g.motherName || '');
        out['coupleData.groom.instagram'] = String(g.instagram || '');
        out['coupleData.bride.nickname'] = String(b.nickname || '');
        out['coupleData.bride.fullName'] = String(b.fullName || '');
        out['coupleData.bride.childOrder'] = String(b.childOrder || '');
        out['coupleData.bride.fatherName'] = String(b.fatherName || '');
        out['coupleData.bride.motherName'] = String(b.motherName || '');
        out['coupleData.bride.instagram'] = String(b.instagram || '');
        out['coupleData.greetingText'] = String(c.greetingText || '');
        out['coupleData.heroSubtitle'] = String(c.heroSubtitle || '');
        out['coupleData.weddingDateLabel'] = String(c.weddingDateLabel || '');
        out['coupleData.city'] = String(c.city || '');
        out['coupleData.openingQuote'] = String(c.openingQuote || '');
        out['coupleData.quoteSource'] = String(c.quoteSource || '');
        out['coupleData.closingGreeting'] = String(c.closingGreeting || '');
        out['coupleData.closingMessage'] = String(c.closingMessage || '');
        out['coupleData.coHosts'] = String(c.coHosts || '');
        out['coupleData.dressCodeNote'] = String(c.dressCodeNote || '');
        out['giftsData.intro'] = String(gf.intro || '');
        out['giftsData.recipientName'] = String(gf.recipientName || '');
        out['giftsData.physicalAddress'] = String(gf.physicalAddress || '');
        Object.keys(ct).forEach(function (ck) {
          out['coupleData.customTexts.' + ck] = String(ct[ck] || '');
        });
        evs.forEach(function (ev, i) {
          out['eventsData.' + i + '.title'] = String(ev.title || '');
          out['eventsData.' + i + '.date'] = String(ev.date || '');
          out['eventsData.' + i + '.venueName'] = String(ev.venueName || '');
          out['eventsData.' + i + '.address'] = String(ev.address || '');
          out['eventsData.' + i + '.dressCode'] = String(ev.dressCode || '');
          out['eventsData.' + i + '.startTime'] = String(ev.startTime || '');
          out['eventsData.' + i + '.endTime'] = String(ev.endTime || '');
          out['eventsData.' + i + '.timezone'] = String(ev.timezone || '');
        });
        sts.forEach(function (st, i) {
          out['loveStory.' + i + '.year'] = String(st.year || '');
          out['loveStory.' + i + '.title'] = String(st.title || '');
          out['loveStory.' + i + '.description'] = String(st.description || '');
        });
        bks.forEach(function (bk, i) {
          out['giftsData.banks.' + i + '.bankName'] = String(bk.bankName || '');
          out['giftsData.banks.' + i + '.accountNumber'] = String(bk.accountNumber || '');
          out['giftsData.banks.' + i + '.accountHolder'] = String(bk.accountHolder || '');
        });
        out['__pair_gb'] = (g.nickname || '') + ' & ' + (b.nickname || '');
        out['__pair_bg'] = (b.nickname || '') + ' & ' + (g.nickname || '');
      }

      collect(prevData, prevMap);
      collect(nextData, nextMap);

      Object.keys(nextMap).forEach(function (path) {
        if (path.startsWith('__')) return;
        if (prevMap[path] === nextMap[path]) return;
        var tagged = document.querySelectorAll('[data-jt-path="' + path + '"]');
        for (var t = 0; t < tagged.length; t++) {
          if (document.activeElement === tagged[t]) continue;
          if (nextMap[path].indexOf('\n') !== -1 || hasOnlyBrChildren(tagged[t])) {
            tagged[t].innerHTML = textToHtmlWithBr(nextMap[path]);
          } else {
            tagged[t].textContent = nextMap[path];
          }
        }
      });

      var diffs = [];
      Object.keys(nextMap).forEach(function (path) {
        var oldVal = (prevMap[path] || '').trim();
        var newVal = (nextMap[path] || '').trim();
        if (oldVal.length >= 2 && oldVal !== newVal) {
          diffs.push({ oldVal: oldVal, newVal: newVal });
        }
      });
      if (diffs.length > 0) {
        diffs.sort(function (a, b) {
          return b.oldVal.length - a.oldVal.length;
        });
        var els = document.querySelectorAll(
          'h1, h2, h3, h4, h5, h6, p, span, blockquote, cite, em, strong, a, div, small, li'
        );
        for (var i = 0; i < els.length; i++) {
          var el = els[i];
          if (el.children && el.children.length > 0 && !hasOnlyBrChildren(el)) continue;
          if (document.activeElement === el) continue;
          var txt = hasOnlyBrChildren(el) ? htmlWithBrToText(el) : (el.textContent || '').trim();
          if (!txt || txt.length > 800) continue;
          for (var j = 0; j < diffs.length; j++) {
            if (txt === diffs[j].oldVal) {
              if (diffs[j].newVal.indexOf('\n') !== -1 || hasOnlyBrChildren(el)) {
                el.innerHTML = textToHtmlWithBr(diffs[j].newVal);
              } else {
                el.textContent = diffs[j].newVal;
              }
              break;
            }
          }
        }
      }

      // Direct image & CSS background-image path sync (works even when prevData had empty URL)
      var nextCouple = nextData.coupleData || {};
      var nextGallery = Array.isArray(nextData.gallery) ? nextData.gallery : [];
      var nextStory = Array.isArray(nextData.loveStory) ? nextData.loveStory : [];
      var imgPathValueMap = {
        coverImageUrl: safeUrl(nextData.coverImageUrl),
        'coupleData.groom.photoUrl': safeUrl(nextCouple.groom && nextCouple.groom.photoUrl),
        'coupleData.bride.photoUrl': safeUrl(nextCouple.bride && nextCouple.bride.photoUrl),
        'coupleData.closingPhotoUrl': safeUrl(nextCouple.closingPhotoUrl),
        'coupleData.liveStreamPhotoUrl': safeUrl(nextCouple.liveStreamPhotoUrl),
        'coupleData.igFilterPhotoUrl': safeUrl(nextCouple.igFilterPhotoUrl),
        'giftsData.qrisUrl': safeUrl(nextData.giftsData && nextData.giftsData.qrisUrl),
      };
      nextGallery.forEach(function (gItem, idx) {
        if (gItem && gItem.imageUrl) {
          imgPathValueMap['gallery.' + idx + '.imageUrl'] = safeUrl(gItem.imageUrl);
        }
      });
      nextStory.forEach(function (stItem, idx) {
        if (stItem && stItem.photoUrl) {
          imgPathValueMap['loveStory.' + idx + '.photoUrl'] = safeUrl(stItem.photoUrl);
        }
      });
      if (nextCouple.customImages && typeof nextCouple.customImages === 'object') {
        Object.keys(nextCouple.customImages).forEach(function (ik) {
          var iu = safeUrl(nextCouple.customImages[ik]);
          if (iu) imgPathValueMap['coupleData.customImages.' + ik] = iu;
        });
      }

      Object.keys(imgPathValueMap).forEach(function (iPath) {
        var nextUrl = imgPathValueMap[iPath];
        if (!nextUrl) return;
        var taggedImgs = document.querySelectorAll('img[data-jt-img-path="' + iPath + '"]');
        for (var ti = 0; ti < taggedImgs.length; ti++) {
          if (taggedImgs[ti].getAttribute('src') !== nextUrl) {
            taggedImgs[ti].setAttribute('src', nextUrl);
          }
        }
        var taggedBgs = document.querySelectorAll('[data-jt-bg-path="' + iPath + '"]');
        var nextQuoted = 'url("' + nextUrl.replace(/"/g, '%22') + '")';
        for (var tb = 0; tb < taggedBgs.length; tb++) {
          if (extractCssBgUrl(taggedBgs[tb]) !== nextUrl) {
            taggedBgs[tb].style.setProperty('background-image', nextQuoted, 'important');
          }
        }
      });

      // Fallback URL replacement across untagged <img> nodes
      var imgPairs = [
        [safeUrl(prevData.coverImageUrl), safeUrl(nextData.coverImageUrl)],
        [
          safeUrl(prevData.coupleData && prevData.coupleData.groom && prevData.coupleData.groom.photoUrl),
          safeUrl(nextData.coupleData && nextData.coupleData.groom && nextData.coupleData.groom.photoUrl),
        ],
        [
          safeUrl(prevData.coupleData && prevData.coupleData.bride && prevData.coupleData.bride.photoUrl),
          safeUrl(nextData.coupleData && nextData.coupleData.bride && nextData.coupleData.bride.photoUrl),
        ],
        [
          safeUrl(prevData.coupleData && prevData.coupleData.closingPhotoUrl),
          safeUrl(nextData.coupleData && nextData.coupleData.closingPhotoUrl),
        ],
        [
          safeUrl(prevData.giftsData && prevData.giftsData.qrisUrl),
          safeUrl(nextData.giftsData && nextData.giftsData.qrisUrl),
        ],
      ];
      var imgs = document.querySelectorAll('img');
      imgPairs.forEach(function (pair) {
        if (!pair[0] || !pair[1] || pair[0] === pair[1]) return;
        for (var k = 0; k < imgs.length; k++) {
          if (imgs[k].getAttribute('src') === pair[0]) {
            imgs[k].setAttribute('src', pair[1]);
          }
        }
      });

      // Ensure QRIS card renders dynamically inside built-in minimalist / gift sections when uploaded
      var nextQris = safeUrl(nextData.giftsData && nextData.giftsData.qrisUrl);
      var giftHost =
        document.getElementById('gifts') ||
        document.getElementById('sec-gift') ||
        document.querySelector('[data-section="gifts"], .gifts-section, .gift-section');
      if (giftHost && !document.getElementById('jt-nk-qris') && !document.getElementById('qris-box') && !document.getElementById('qris-card')) {
        var autoQris = document.getElementById('jt-auto-qris');
        if (nextQris) {
          if (!autoQris) {
            autoQris = document.createElement('div');
            autoQris.id = 'jt-auto-qris';
            autoQris.style.cssText = 'text-align:center;margin:1.25rem auto;max-width:220px;';
            giftHost.appendChild(autoQris);
          }
          autoQris.innerHTML =
            '<p style="font-size:12px;opacity:.75;margin-bottom:8px;">Pindai Kode QRIS</p>' +
            '<img src="' +
            escapeHtml(nextQris) +
            '" alt="QRIS" data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Gambar QRIS" style="width:100%;height:auto;border-radius:8px;border:1px solid rgba(0,0,0,.12);">';
        } else if (inlineEditEnabled) {
          if (!autoQris) {
            autoQris = document.createElement('div');
            autoQris.id = 'jt-auto-qris';
            autoQris.style.cssText = 'text-align:center;margin:1.25rem auto;max-width:220px;';
            giftHost.appendChild(autoQris);
          }
          autoQris.innerHTML =
            '<div data-jt-img-path="giftsData.qrisUrl" data-jt-img-label="Unggah Kode QRIS" style="padding:14px;border:1.5px dashed rgba(217,119,6,0.85);border-radius:8px;cursor:pointer;font-size:12px;">Klik untuk unggah Gambar QRIS</div>';
        } else if (autoQris && autoQris.parentNode) {
          autoQris.parentNode.removeChild(autoQris);
        }
      }
    }

    // Re-tag & re-apply custom overrides when modals or dynamic views open
    if (typeof MutationObserver === 'function' && document.body && !document.body.__jtObserved) {
      document.body.__jtObserved = true;
      var mutTimer = null;
      var observer = new MutationObserver(function () {
        if (isApplyingAutoDom) return;
        var cur = activeBridgeInvitation || inv;
        var hasCustom =
          cur &&
          cur.coupleData &&
          ((cur.coupleData.customTexts && Object.keys(cur.coupleData.customTexts).length > 0) ||
            (cur.coupleData.customImages && Object.keys(cur.coupleData.customImages).length > 0));
        if (!inlineEditEnabled && !hasCustom) return;
        if (mutTimer) global.clearTimeout(mutTimer);
        mutTimer = global.setTimeout(function () {
          tagEditableNodesByData(cur);
        }, 60);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    global.addEventListener('message', function (event) {
      if (event.origin !== global.location.origin) return;
      var payload = event.data;
      if (!payload || !payload.type) return;
      if (payload.type === 'jigsatech:stop-audio') {
        forceStoppedAudio = true;
        recomputeAudioBlocked();
        stopAllPageAudio(true);
        return;
      }
      if (payload.type === 'jigsatech:edit-mode') {
        applyEditModeClass(Boolean(payload.enabled));
        var curForMode = activeBridgeInvitation || inv;
        if (typeof hydrateMinimalistLive === 'function') hydrateMinimalistLive(curForMode);
        if (typeof hydrateAdventureLive === 'function') hydrateAdventureLive(curForMode);
        if (typeof hydrateEditorialLive === 'function') hydrateEditorialLive(curForMode);
        if (typeof hydrateStageLive === 'function' && activeStage) hydrateStageLive();
        if (typeof activeApplyFn === 'function') activeApplyFn(curForMode);
        tagEditableNodesByData(curForMode);
      } else if (payload.type === 'jigsatech:preview-update' && payload.invitation) {
        forceStoppedAudio = false;
        if (typeof payload.guestName === 'string') {
          guestParam = payload.guestName.trim();
          var liveGuestSelectors =
            '#cover-guest-name, #guest-name, [data-guest-name], .guest-name-display, [data-jigsatech="guest-name"], [data-bind="guestName"]';
          try {
            var gNodes = document.querySelectorAll(liveGuestSelectors);
            for (var gi = 0; gi < gNodes.length; gi++) {
              if (document.activeElement !== gNodes[gi]) {
                gNodes[gi].textContent = guestParam || 'Tamu Kehormatan';
              }
            }
          } catch (_ge) {}
        }
        try {
          hydrateGenericTemplateNamesAndDates(payload.invitation);
        } catch (_gde) {}
        try {
          syncMusicPolicy(payload.invitation);
        } catch (_me) {}
        var previousData = activeBridgeInvitation || inv;
        activeBridgeInvitation = payload.invitation;
        syncLiveSnapshotVariables(payload.invitation);
        try {
          applyLiveFieldDiff(previousData, payload.invitation);
        } catch (_de) {}
        try {
          if (typeof hydrateMinimalistLive === 'function') {
            hydrateMinimalistLive(payload.invitation);
          }
        } catch (_minE) {}
        try {
          if (typeof hydrateAdventureLive === 'function') {
            hydrateAdventureLive(payload.invitation);
          }
        } catch (_advE) {}
        try {
          if (typeof hydrateEditorialLive === 'function') {
            hydrateEditorialLive(payload.invitation);
          }
        } catch (_edE) {}
        try {
          if (typeof hydrateStageLive === 'function' && activeStage) {
            hydrateStageLive();
          }
        } catch (_stE) {}
        try {
          if (typeof activeApplyFn === 'function') {
            activeApplyFn(payload.invitation);
          }
        } catch (_apE) {}
        try {
          tagEditableNodesByData(payload.invitation);
        } catch (_te) {}
      } else if (payload.type === 'jigsatech:request-template-schema') {
        collectTemplateSchemaFields(true);
      } else if (payload.type === 'jigsatech:highlight-field') {
        highlightInspectTarget(payload.path || '');
      }
    });
  }

  function canonicalizeInspectPath(rawPath) {
    var path = String(rawPath || '').trim();
    if (!path) return '';
    if (path.indexOf('gallery.') === 0 || path === 'gallery') return 'gallery';
    if (path.indexOf('eventsData.') === 0 || path === 'eventsData') return 'eventsData';
    if (path.indexOf('giftsData.banks.') === 0 || path === 'giftsData.banks') return 'giftsData.banks';
    if (path.indexOf('loveStory.') === 0) {
      if (path.slice(-9) === '.photoUrl') return 'loveStory.photoUrl';
      return 'loveStory';
    }
    return path;
  }

  function getPreviewSectionName(el, kind) {
    var secEl =
      el && el.closest
        ? el.closest(
            'section[id], header[id], footer[id], [data-nk-section], [data-section], main > section, main > header, main > footer, div[id]'
          )
        : null;
    var rawKey = '';
    if (secEl) {
      rawKey = String(
        secEl.getAttribute('data-nk-section') ||
          secEl.getAttribute('data-section') ||
          secEl.id ||
          ''
      )
        .toLowerCase()
        .trim();
    }
    var testKey = rawKey || String((el && el.className) || '').toLowerCase();
    if (/(cover|hero|opening|sampul|intro|header|masthead|banner)/.test(testKey)) return 'Sampul';
    if (/(quote|ayat|greeting|salam|doa-pembuka|bismillah)/.test(testKey)) return 'Salam & Kutipan';
    if (/(couple|bride|groom|mempelai|profile|pengantin)/.test(testKey)) return 'Mempelai';
    if (/(countdown|timer|hitung|savethedate|save-the-date|save_the_date)/.test(testKey)) return 'Countdown & Tanggal';
    if (/(event|events|acara|schedule|akad|resepsi|venue|location|lokasi|map|maps|rundown)/.test(testKey)) return 'Acara & Lokasi';
    if (/(story|stories|kisah|cerita|journey|timeline)/.test(testKey)) return 'Cerita Cinta';
    if (/(gallery|galeri|moment|moments|photo|foto)/.test(testKey)) return 'Galeri Foto';
    if (/(video|videos|cuplikan|film|reel|teaser)/.test(testKey)) return 'Video';
    if (/(gift|gifts|amplop|kado|hadiah|rekening|transfer|bank|qris)/.test(testKey)) return 'Amplop & Hadiah';
    if (/(rsvp|wish|wishes|ucapan|guestbook|tamu|kehadiran)/.test(testKey)) return 'RSVP & Ucapan';
    if (/(live|stream|streaming|filter|ig-filter)/.test(testKey)) return 'Live & Filter';
    if (/(closing|footer|penutup|thanks|outro|turut)/.test(testKey)) return 'Penutup';

    if (secEl) {
      var heading = secEl.querySelector('h1, h2, h3');
      if (heading) {
        var hTxt = String(heading.textContent || '').replace(/\s+/g, ' ').trim();
        if (hTxt && hTxt.length >= 2 && hTxt.length <= 36) {
          return hTxt;
        }
      }
    }
    if (rawKey && !/^(root|app|main|page|wrapper|content|container|sec|section)$/.test(rawKey)) {
      var pretty = rawKey.replace(/^(sec|section)[-_]+/, '').replace(/[-_]+/g, ' ').trim();
      if (pretty) {
        return pretty.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
      }
    }
    return kind === 'image' ? 'Foto Lainnya' : 'Konten Lainnya';
  }

  function inferInspectLabel(path, kind, el) {
    var known = {
      coverImageUrl: { label: 'Foto Sampul / Hero Utama', section: 'Sampul' },
      'coupleData.groom.photoUrl': { label: 'Foto Profil Mempelai Pria', section: 'Mempelai' },
      'coupleData.bride.photoUrl': { label: 'Foto Profil Mempelai Wanita', section: 'Mempelai' },
      'coupleData.closingPhotoUrl': { label: 'Foto Penutup', section: 'Penutup' },
      'coupleData.liveStreamPhotoUrl': { label: 'Foto Live Stream', section: 'Live & Filter' },
      'coupleData.igFilterPhotoUrl': { label: 'Foto Filter Instagram', section: 'Live & Filter' },
      'giftsData.qrisUrl': { label: 'Gambar Kode QRIS', section: 'Amplop & Hadiah' },
      gallery: { label: 'Galeri Foto Pre-Wedding', section: 'Galeri Foto' },
      'loveStory.photoUrl': { label: 'Foto Momen Love Story', section: 'Cerita Cinta' },
      'coupleData.groom.nickname': { label: 'Nama Panggilan Mempelai Pria', section: 'Mempelai' },
      'coupleData.groom.fullName': { label: 'Nama Lengkap Mempelai Pria', section: 'Mempelai' },
      'coupleData.groom.childOrder': { label: 'Urutan Anak Mempelai Pria', section: 'Mempelai' },
      'coupleData.groom.fatherName': { label: 'Nama Ayah Mempelai Pria', section: 'Mempelai' },
      'coupleData.groom.motherName': { label: 'Nama Ibu Mempelai Pria', section: 'Mempelai' },
      'coupleData.groom.instagram': { label: 'Instagram Mempelai Pria', section: 'Mempelai' },
      'coupleData.bride.nickname': { label: 'Nama Panggilan Mempelai Wanita', section: 'Mempelai' },
      'coupleData.bride.fullName': { label: 'Nama Lengkap Mempelai Wanita', section: 'Mempelai' },
      'coupleData.bride.childOrder': { label: 'Urutan Anak Mempelai Wanita', section: 'Mempelai' },
      'coupleData.bride.fatherName': { label: 'Nama Ayah Mempelai Wanita', section: 'Mempelai' },
      'coupleData.bride.motherName': { label: 'Nama Ibu Mempelai Wanita', section: 'Mempelai' },
      'coupleData.bride.instagram': { label: 'Instagram Mempelai Wanita', section: 'Mempelai' },
      'coupleData.weddingDateLabel': { label: 'Label Tanggal di Sampul', section: 'Sampul' },
      'coupleData.city': { label: 'Kota Acara', section: 'Sampul' },
      'coupleData.openingQuote': { label: 'Kutipan Pembuka / Ayat Suci', section: 'Salam & Kutipan' },
      'coupleData.quoteSource': { label: 'Sumber Kutipan', section: 'Salam & Kutipan' },
      'coupleData.greetingText': { label: 'Salam Pembuka', section: 'Salam & Kutipan' },
      'coupleData.heroSubtitle': { label: 'Subjudul Sampul / Pembuka', section: 'Sampul' },
      'coupleData.closingGreeting': { label: 'Salam Penutup', section: 'Penutup' },
      'coupleData.closingMessage': { label: 'Pesan Penutup', section: 'Penutup' },
      'coupleData.coHosts': { label: 'Turut Mengundang', section: 'Penutup' },
      'coupleData.dressCodeNote': { label: 'Catatan Dress Code', section: 'Acara & Lokasi' },
      'giftsData.intro': { label: 'Pengantar Tanda Kasih', section: 'Amplop & Hadiah' },
      'giftsData.recipientName': { label: 'Nama Penerima Kado Fisik', section: 'Amplop & Hadiah' },
      'giftsData.physicalAddress': { label: 'Alamat Kirim Kado Fisik', section: 'Amplop & Hadiah' },
      'giftsData.banks': { label: 'Daftar Rekening / E-Wallet', section: 'Amplop & Hadiah' },
      eventsData: { label: 'Jadwal & Lokasi Acara', section: 'Acara & Lokasi' },
      loveStory: { label: 'Lini Masa Love Story', section: 'Cerita Cinta' },
    };
    if (known[path]) return known[path];

    var secName = getPreviewSectionName(el, kind);

    if (kind === 'image') {
      var imgLabel =
        (el && (el.getAttribute('data-jt-img-label') || el.getAttribute('data-jt-bg-label') || el.getAttribute('alt'))) ||
        '';
      var cleanImgLabel = String(imgLabel).replace(/^Ganti\s+/i, '').trim();
      return {
        label: cleanImgLabel ? cleanImgLabel.slice(0, 60) : 'Foto ' + secName,
        section: secName,
      };
    }

    var rawSample = el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
    var shortLabel = rawSample
      ? rawSample.length > 42 ? rawSample.slice(0, 42) + '...' : rawSample
      : 'Teks ' + secName;
    return { label: shortLabel, section: secName };
  }

  var JT_BOILERPLATE_TEXTS = {
    hari: 1, jam: 1, menit: 1, detik: 1, days: 1, hours: 1, minutes: 1, seconds: 1,
    galeri: 1, gallery: 1, momen: 1, 'momen kami': 1, cuplikan: 1, video: 1, videos: 1,
    kisah: 1, 'kisah kami': 1, cerita: 1, 'cerita kami': 1, 'cerita cinta': 1, 'love story': 1,
    'doa & ucapan': 1, 'doa dan ucapan': 1, ucapan: 1, 'ucapan & doa': 1, 'buku tamu': 1,
    rsvp: 1, konfirmasi: 1, 'konfirmasi kehadiran': 1, 'amplop digital': 1, amplop: 1,
    'tanda kasih': 1, kado: 1, hadiah: 1, 'kado fisik': 1, 'wedding gift': 1, gifts: 1,
    mempelai: 1, 'kedua mempelai': 1, 'mempelai pria': 1, 'mempelai wanita': 1,
    groom: 1, bride: 1, 'the groom': 1, 'the bride': 1,
    acara: 1, jadwal: 1, 'jadwal acara': 1, 'rangkaian acara': 1, 'detail acara': 1,
    'waktu & lokasi': 1, 'waktu dan lokasi': 1, 'save the date': 1, 'simpan ke kalender': 1,
    'simpan kalender': 1, 'add to calendar': 1, kalender: 1,
    'turut mengundang': 1, penutup: 1, 'terima kasih': 1, terimakasih: 1,
    lokasi: 1, alamat: 1, waktu: 1, tanggal: 1, 'dress code': 1, dresscode: 1,
    'live streaming': 1, 'live stream': 1, 'filter ig': 1, 'filter instagram': 1,
    salin: 1, 'salin nomor': 1, 'salin rekening': 1, 'salin nomor rekening': 1, 'salin alamat': 1,
    bagikan: 1, 'buka undangan': 1, tutup: 1, kirim: 1, 'kirim ucapan': 1, batal: 1,
    'lihat lokasi': 1, 'buka peta': 1, 'buka google maps': 1, 'google maps': 1, 'arah lokasi': 1,
    'the wedding of': 1, 'undangan pernikahan': 1, 'wedding invitation': 1,
    'kepada yth': 1, 'bapak/ibu/saudara/i': 1,
    scroll: 1, tap: 1, geser: 1, klik: 1, mulai: 1, selanjutnya: 1, sebelumnya: 1,
    'putar musik': 1, musik: 1, hening: 1, 'hitung mundur': 1, countdown: 1,
    'menuju hari bahagia': 1, 'menghitung hari bahagia': 1, 'hari bahagia': 1,
    'hari ini hari bahagia kami': 1, 'acara telah berlangsung': 1,
    'acara telah berlangsung. terima kasih atas doa restunya': 1,
    'sebagian momen yang ingin kami bagi bersama anda': 1,
    'kirim konfirmasi': 1, 'nama lengkap': 1, 'jumlah tamu': 1, 'status kehadiran': 1,
    hadir: 1, 'tidak hadir': 1, berhalangan: 1, 'masih ragu': 1, pesan: 1, doa: 1,
    'transfer digital': 1, 'kirim kado': 1, kembali: 1, menu: 1, beranda: 1,
    copy: 1, copied: 1, close: 1, open: 1, next: 1, prev: 1, previous: 1,
  };

  function isDateOrCoupleNameText(rawText) {
    if (!rawText) return false;
    var t = String(rawText || '').trim();
    var lower = t.toLowerCase();

    // 1. Wedding Date patterns
    if (
      /\b\d{1,2}\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/i.test(
        t
      )
    ) {
      return true;
    }
    if (
      /\b(Senin|Selasa|Rabu|Kamis|Jum['’]?at|Sabtu|Minggu|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,.\s]+\d{1,2}\b/i.test(
        t
      )
    ) {
      return true;
    }
    if (/^\s*\d{1,2}\s*([·•./-])\s*\d{1,2}\s*\1\s*\d{2,4}\s*$/.test(t)) {
      return true;
    }
    if (
      /^\s*(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\s*$/i.test(
        t
      )
    ) {
      return true;
    }

    // 2. Couple Name patterns ("A & B", "A and B", "A dan B", "A + B")
    var pairMatch = t.match(/\b([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)\s*(?:&|and|dan|\+)\s*([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)\b/i);
    if (
      pairMatch &&
      !/(syarat|ketentuan|kebijakan|privacy|terms|condition|doa|ucapan|restu|waktu|lokasi|tempat|ayah|ibu|bapak|orang\s*tua|keluarga|sdr|sdri|rekening|kado|hadiah|tamu|undangan)/i.test(
        lower
      )
    ) {
      return true;
    }

    // Check against active invitation groom/bride names
    var c = (activeBridgeInvitation && activeBridgeInvitation.coupleData) || (inv && inv.coupleData) || {};
    var g = c.groom || {};
    var b = c.bride || {};
    var gNick = String(g.nickname || '').trim().toLowerCase();
    var bNick = String(b.nickname || '').trim().toLowerCase();
    var gFull = String(g.fullName || '').trim().toLowerCase();
    var bFull = String(b.fullName || '').trim().toLowerCase();
    var wDate = String(c.weddingDateLabel || '').trim().toLowerCase();

    if (wDate && wDate.length >= 4 && lower.indexOf(wDate) !== -1) return true;
    if (gNick && gNick.length >= 3 && (lower === gNick || lower.indexOf(' ' + gNick + ' ') !== -1)) return true;
    if (bNick && bNick.length >= 3 && (lower === bNick || lower.indexOf(' ' + bNick + ' ') !== -1)) return true;
    if (gFull && gFull.length >= 4 && (lower === gFull || lower.indexOf(gFull) !== -1)) return true;
    if (bFull && bFull.length >= 4 && (lower === bFull || lower.indexOf(bFull) !== -1)) return true;

    return false;
  }

  function isMeaningfulSchemaText(rawText, el, path) {
    if (!path || path.indexOf('coupleData.customTexts.') !== 0) return true;
    var txt = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!txt || txt.length < 2 || /^\d{1,4}$/.test(txt)) return false;
    if (isDateOrCoupleNameText(txt)) return false;
    if (
      path.indexOf('link_gmaps') !== -1 ||
      path.indexOf('link_video') !== -1 ||
      path.indexOf('link_stream') !== -1
    ) {
      return true;
    }
    var txt = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!txt || txt.length < 2 || /^\d{1,4}$/.test(txt)) return false;
    var norm = txt.toLowerCase().replace(/[.!,:;\u2026]+$/g, '').trim();
    if (JT_BOILERPLATE_TEXTS[norm] || JT_BOILERPLATE_TEXTS[txt.toLowerCase()]) return false;
    if (/^(hari ini|acara telah|menuju hari|menghitung hari|sebagian momen|ketuk foto|klik foto|geser untuk|scroll untuk|salin|buka google|lihat peta|simpan ke kalender|kirim ucapan|kirim doa|tampilkan kartu|sembunyikan kartu|copyright|\u00A9|made with|powered by)/i.test(txt)) {
      return false;
    }
    var secEl = el && el.closest ? el.closest('section[id], header[id], footer[id]') : null;
    var secId = secEl && secEl.id ? String(secEl.id).toLowerCase() : '';
    var hasImportantValue = /(https?:\/\/|@\w|#\w|\d{1,2}[:.]\d{2}|\d{4}|\d{1,2}\s*[\u00B7\u2022./-]\s*\d{1,2}|\d{6,})/i.test(txt);
    if (/(countdown|timer|nav|menu|tab|preloader|toast|lightbox)/.test(secId) && !hasImportantValue) {
      return false;
    }
    if (
      norm.split(/\s+/).length === 1 &&
      /(gallery|galeri|video|videos|rsvp|gift|gifts|wish|wishes|story|stories|closing|footer)/.test(secId) &&
      !hasImportantValue
    ) {
      return false;
    }
    return true;
  }

  function collectTemplateSchemaFields(forceReplace) {
    if (!document.body) return;
    try {
      hydrateGenericTemplateNamesAndDates(activeBridgeInvitation || inv || {});
      tagEditableNodesByData(activeBridgeInvitation || inv || {});
    } catch (_err) {
      return;
    }
    var isCustomZipPath =
      typeof global.location !== 'undefined' &&
      String(global.location.pathname || '').indexOf('/uploaded-templates/') === 0;
    var fieldsMap = {};
    var order = [];

    function register(rawPath, kind, el, sampleText, sampleImageUrl, labelOverride, sectionOverride) {
      var canon = canonicalizeInspectPath(rawPath);
      if (!canon) return;
      if (
        !isInspectMode &&
        !isCustomZipPath &&
        (canon.indexOf('coupleData.customTexts.') === 0 ||
          canon.indexOf('coupleData.customImages.') === 0)
      ) {
        return;
      }
      if (!fieldsMap[canon]) {
        var meta = inferInspectLabel(canon, kind, el);
        fieldsMap[canon] = {
          path: canon,
          kind: kind,
          label: labelOverride || meta.label,
          section: sectionOverride || meta.section,
          sampleText: sampleText || undefined,
          sampleImageUrl: sampleImageUrl || undefined,
        };
        order.push(canon);
      } else {
        if (sampleText && !fieldsMap[canon].sampleText) {
          fieldsMap[canon].sampleText = sampleText;
        }
        if (sampleImageUrl && !fieldsMap[canon].sampleImageUrl) {
          fieldsMap[canon].sampleImageUrl = sampleImageUrl;
        }
      }
    }

    // Traverse all editable elements in true visual top-to-bottom DOM order matching the preview
    var orderedNodes = document.querySelectorAll(
      '[data-jt-img-path], [data-jt-img-key], [data-jt-bg-path], [data-jt-bg-key], [data-jt-href-path], [data-jt-href-key], [data-jt-src-path], [data-jt-src-key], [data-jt-path], [data-jt-auto-key]'
    );
    for (var n = 0; n < orderedNodes.length; n++) {
      var node = orderedNodes[n];
      var iKey = node.getAttribute('data-jt-img-key');
      var iPath = iKey ? 'coupleData.customImages.' + iKey : node.getAttribute('data-jt-img-path');
      if (iPath) {
        register(iPath, 'image', node, undefined, node.getAttribute('src') || '');
      }
      var bKey = node.getAttribute('data-jt-bg-key');
      var bPath = bKey ? 'coupleData.customImages.' + bKey : node.getAttribute('data-jt-bg-path');
      if (bPath) {
        register(bPath, 'image', node, undefined, extractCssBgUrl(node));
      }
      var hKey = node.getAttribute('data-jt-href-key');
      var hPath = hKey ? 'coupleData.customTexts.' + hKey : node.getAttribute('data-jt-href-path');
      if (hPath) {
        register(
          hPath,
          'text',
          node,
          node.getAttribute('href') || '',
          undefined,
          node.getAttribute('data-jt-href-label') || 'Link Google Maps',
          getPreviewSectionName(node, 'text') === 'Konten Lainnya'
            ? 'Acara & Lokasi'
            : getPreviewSectionName(node, 'text')
        );
      }
      var sKey = node.getAttribute('data-jt-src-key');
      var sPath = sKey ? 'coupleData.customTexts.' + sKey : node.getAttribute('data-jt-src-path');
      if (sPath) {
        var isMapSrc = sPath.indexOf('link_gmaps') !== -1;
        register(
          sPath,
          'text',
          node,
          node.getAttribute('src') || '',
          undefined,
          node.getAttribute('data-jt-src-label') ||
            (isMapSrc ? 'Embed Peta Google Maps' : 'Link Video / YouTube'),
          getPreviewSectionName(node, 'text') === 'Konten Lainnya'
            ? isMapSrc
              ? 'Acara & Lokasi'
              : 'Video'
            : getPreviewSectionName(node, 'text')
        );
      }
      var aKey = node.getAttribute('data-jt-auto-key');
      var tPath = aKey ? 'coupleData.customTexts.' + aKey : node.getAttribute('data-jt-path');
      if (tPath) {
        var txt = (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        if (txt && (isInspectMode || forceReplace || isMeaningfulSchemaText(txt, node, tPath))) {
          register(tPath, 'text', node, txt, undefined);
        }
      }
    }

    var out = order.map(function (k) {
      return fieldsMap[k];
    });
    try {
      if (global.parent && global.parent !== global) {
        global.parent.postMessage(
          {
            type: isInspectMode && !forceReplace ? 'jigsatech:inspect-report' : 'jigsatech:template-schema',
            title: document.title || '',
            replace: Boolean(forceReplace || isCustomZipPath),
            isCustomZip: isCustomZipPath,
            fields: out,
          },
          global.location.origin
        );
      }
    } catch (_err) {}
  }

  function collectInspectableFields() {
    collectTemplateSchemaFields();
  }

  var highlightClearTimer = null;
  function highlightInspectTarget(rawPath) {
    injectInlineEditStyles();
    if (highlightClearTimer) {
      global.clearTimeout(highlightClearTimer);
      highlightClearTimer = null;
    }
    var old = document.querySelectorAll('.jt-inspect-highlight');
    for (var i = 0; i < old.length; i++) {
      old[i].classList.remove('jt-inspect-highlight');
    }
    if (!rawPath) return;
    var canon = canonicalizeInspectPath(rawPath);
    var selector =
      '[data-jt-path="' + rawPath + '"],' +
      '[data-jt-img-path="' + rawPath + '"],' +
      '[data-jt-bg-path="' + rawPath + '"],' +
      '[data-jt-href-path="' + rawPath + '"],' +
      '[data-jt-src-path="' + rawPath + '"]';
    var matches = document.querySelectorAll(selector);
    if (!matches.length && canon !== rawPath) {
      matches = document.querySelectorAll(
        '[data-jt-path^="' + canon + '."],' +
        '[data-jt-img-path^="' + canon + '."],' +
        '[data-jt-path="' + canon + '"],' +
        '[data-jt-img-path="' + canon + '"],' +
        '[data-jt-href-path="' + canon + '"],' +
        '[data-jt-src-path="' + canon + '"]'
      );
    }
    var scrolled = false;
    for (var m = 0; m < matches.length; m++) {
      matches[m].classList.add('jt-inspect-highlight');
      if (!scrolled && matches[m].scrollIntoView) {
        try {
          matches[m].scrollIntoView({ behavior: 'smooth', block: 'center' });
          scrolled = true;
        } catch (_e) {}
      }
    }
    if (matches.length > 0 && !isInspectMode) {
      highlightClearTimer = global.setTimeout(function () {
        for (var k = 0; k < matches.length; k++) {
          matches[k].classList.remove('jt-inspect-highlight');
        }
      }, 2600);
    }
  }

  var inspectActive = isInspectMode;
  var inspectSelectedSet = {};
  var inspectTooltipEl = null;
  var lastInspectHoverEl = null;

  function ensureInspectTooltip() {
    if (inspectTooltipEl && document.body && document.body.contains(inspectTooltipEl)) {
      return inspectTooltipEl;
    }
    if (!document.body) return null;
    var existing = document.getElementById('jt-inspect-tooltip');
    if (existing) {
      inspectTooltipEl = existing;
      return existing;
    }
    var tip = document.createElement('div');
    tip.id = 'jt-inspect-tooltip';
    document.body.appendChild(tip);
    inspectTooltipEl = tip;
    return tip;
  }

  function clearInspectHover() {
    if (lastInspectHoverEl && lastInspectHoverEl.classList) {
      lastInspectHoverEl.classList.remove('jt-inspect-hover');
    }
    lastInspectHoverEl = null;
    if (inspectTooltipEl) {
      inspectTooltipEl.style.display = 'none';
    }
  }

  function syncInspectSelectedClasses() {
    var old = document.querySelectorAll('.jt-inspect-selected');
    for (var i = 0; i < old.length; i++) {
      old[i].classList.remove('jt-inspect-selected');
    }
    var nodes = document.querySelectorAll('[data-jt-path], [data-jt-img-path], [data-jt-bg-path]');
    for (var n = 0; n < nodes.length; n++) {
      var raw =
        nodes[n].getAttribute('data-jt-path') ||
        nodes[n].getAttribute('data-jt-img-path') ||
        nodes[n].getAttribute('data-jt-bg-path');
      if (!raw) continue;
      var canon = canonicalizeInspectPath(raw);
      if (inspectSelectedSet[canon] || inspectSelectedSet[raw]) {
        nodes[n].classList.add('jt-inspect-selected');
      }
    }
  }

  function hasOpaqueBackgroundColor(el) {
    if (!el || !global.getComputedStyle) return false;
    var cs = global.getComputedStyle(el);
    if (!cs) return false;
    var bg = String(cs.backgroundColor || '').trim();
    if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') return false;
    var m = bg.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return false;
    var alpha = m[1] !== undefined ? parseFloat(m[1]) : 1;
    return !isNaN(alpha) && alpha >= 0.85;
  }

  function ensureInspectTagOnElement(el, kind) {
    if (!el) return null;
    if (kind === 'image') {
      var existImg = el.getAttribute('data-jt-img-path') || el.getAttribute('data-jt-bg-path');
      if (existImg) return existImg;
      var iKey = el.getAttribute('data-jt-img-key');
      if (!iKey) {
        var iSec = el.closest('section[id], header[id], footer[id], div[id], main');
        var iScope = iSec && iSec.id ? sanitizeKeyPart(iSec.id) : 'root';
        var allTagged = document.querySelectorAll('[data-jt-img-key="' + 'pick_' + iScope + '"], [data-jt-img-key^="pick_' + iScope + '_"]');
        var idx = allTagged.length + 1;
        iKey = 'pick_' + iScope + '_' + idx;
        while (document.querySelector('[data-jt-img-key="' + iKey + '"], [data-jt-bg-key="' + iKey + '"]')) {
          idx++;
          iKey = 'pick_' + iScope + '_' + idx;
        }
        el.setAttribute('data-jt-img-key', iKey);
      }
      var iPath = 'coupleData.customImages.' + iKey;
      el.setAttribute(String(el.tagName || '').toUpperCase() === 'IMG' ? 'data-jt-img-path' : 'data-jt-bg-path', iPath);
      return iPath;
    }

    var existTxt = el.getAttribute('data-jt-path');
    if (existTxt) return existTxt;
    var tKey = el.getAttribute('data-jt-auto-key');
    if (!tKey) {
      var tSec = el.closest('section[id], header[id], footer[id], div[id], main');
      var tScope = tSec && tSec.id ? sanitizeKeyPart(tSec.id) : 'root';
      var tBase = el.id ? 'id_' + sanitizeKeyPart(el.id) : 'txt_' + tScope;
      var allTxt = document.querySelectorAll('[data-jt-auto-key^="' + tBase + '"]');
      var tIdx = allTxt.length + 1;
      tKey = el.id ? tBase : tBase + '_' + tIdx;
      while (document.querySelector('[data-jt-auto-key="' + tKey + '"]')) {
        tIdx++;
        tKey = tBase + '_' + tIdx;
      }
      el.setAttribute('data-jt-auto-key', tKey);
    }
    var tPath = 'coupleData.customTexts.' + tKey;
    el.setAttribute('data-jt-path', tPath);
    return tPath;
  }

  function isDirectPickableTextElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = String(el.tagName || '').toUpperCase();
    if (
      tag === 'SCRIPT' ||
      tag === 'STYLE' ||
      tag === 'NOSCRIPT' ||
      tag === 'SVG' ||
      tag === 'PATH' ||
      tag === 'CIRCLE' ||
      tag === 'RECT' ||
      tag === 'LINE' ||
      tag === 'POLYLINE' ||
      tag === 'POLYGON' ||
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'AUDIO' ||
      tag === 'VIDEO' ||
      tag === 'IMG'
    ) {
      return false;
    }
    if (isSkippedTextElement(el, true)) return false;
    if (el.children && el.children.length > 0 && !hasOnlyBrChildren(el)) {
      // Allow inline button/link/label containing only small SVG icon + text nodes
      var hasDirectText = false;
      var hasBlock = false;
      for (var i = 0; i < el.childNodes.length; i++) {
        var cn = el.childNodes[i];
        if (cn.nodeType === 3 && /[a-zA-Z0-9\u00C0-\u024F\u0600-\u06FF]/.test(cn.nodeValue || '')) {
          hasDirectText = true;
        } else if (cn.nodeType === 1) {
          var cTag = String(cn.tagName || '').toUpperCase();
          if (cTag !== 'SVG' && cTag !== 'BR' && cTag !== 'I' && cTag !== 'SPAN' && cTag !== 'EM' && cTag !== 'STRONG' && cTag !== 'B') {
            hasBlock = true;
            break;
          }
        }
      }
      if (!hasDirectText || hasBlock) return false;
    }
    var txt = (el.textContent || '').trim();
    return Boolean(txt && txt.length <= 800 && /[a-zA-Z0-9\u00C0-\u024F\u0600-\u06FF]/.test(txt));
  }

  function resolveInspectPickTarget(clientX, clientY) {
    var stack =
      typeof document.elementsFromPoint === 'function'
        ? document.elementsFromPoint(clientX, clientY)
        : [];
    var bgMatch = null;
    var hitOpaqueCard = false;

    for (var i = 0; i < stack.length; i++) {
      var el = stack[i];
      if (!el || el === document.body || el === document.documentElement) continue;
      if (el.id === 'jt-photo-hover-pill' || el.id === 'jt-inspect-tooltip') continue;
      if (el.closest && el.closest('#music-btn, .music-btn, [data-nk-music], audio, video')) {
        return null;
      }
      if (!isElementVisuallyVisible(el)) continue;

      // 1. Direct tagged text on element itself
      if (el.getAttribute('data-jt-path')) {
        return { kind: 'text', el: el };
      }

      // 2. Direct tagged image on element itself
      if (el.getAttribute('data-jt-img-path')) {
        return { kind: 'image', el: el };
      }

      // 3. Untagged visible <img> directly under cursor
      if (String(el.tagName || '').toUpperCase() === 'IMG' && !isSkippedImageElement(el, true)) {
        ensureInspectTagOnElement(el, 'image');
        return { kind: 'image', el: el };
      }

      // 4. Untagged visible text leaf element directly under cursor (e.g. "14", buttons, dates, labels)
      if (isDirectPickableTextElement(el)) {
        ensureInspectTagOnElement(el, 'text');
        return { kind: 'text', el: el };
      }

      // 5. Tightly wrapping tagged parent text (e.g. icon/span inside a tagged label)
      var directTextParent = el.closest ? el.closest('[data-jt-path]') : null;
      if (directTextParent && isElementVisuallyVisible(directTextParent)) {
        return { kind: 'text', el: directTextParent };
      }

      // 6. Direct background image on this element (only if not behind an opaque card)
      if (!hitOpaqueCard && el.getAttribute('data-jt-bg-path') && !bgMatch) {
        bgMatch = { kind: 'image', el: el };
      }

      // Stop piercing behind solid/opaque white cards so background flowers don't hijack clicks
      if (hasOpaqueBackgroundColor(el)) {
        hitOpaqueCard = true;
      }
    }

    if (bgMatch) return bgMatch;
    return null;
  }

  function buildInspectFieldFromEl(resolved) {
    if (!resolved || !resolved.el) return null;
    var el = resolved.el;
    var rawPath =
      el.getAttribute('data-jt-path') ||
      el.getAttribute('data-jt-img-path') ||
      el.getAttribute('data-jt-bg-path');
    if (!rawPath) return null;
    var canon = canonicalizeInspectPath(rawPath);
    var kind =
      el.getAttribute('data-jt-img-path') || el.getAttribute('data-jt-bg-path')
        ? 'image'
        : 'text';
    var meta = inferInspectLabel(canon, kind, el);
    var sampleText =
      kind === 'text'
        ? (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 180)
        : undefined;
    var sampleImageUrl = undefined;
    if (kind === 'image') {
      if (el.getAttribute('data-jt-img-path')) {
        sampleImageUrl = el.getAttribute('src') || el.currentSrc || undefined;
      } else {
        sampleImageUrl = extractCssBgUrl(el) || undefined;
      }
    }
    return {
      path: canon,
      kind: kind,
      label: meta.label,
      section: meta.section,
      enabled: true,
      sampleText: sampleText || undefined,
      sampleImageUrl: sampleImageUrl || undefined,
    };
  }

  function installInspectBridge() {
    if (!isInspectMode) return;
    injectInlineEditStyles();
    if (document.body) {
      document.body.classList.add('jt-inspect-mode');
      document.body.classList.toggle('jt-inspect-active', inspectActive);
    }

    document.addEventListener(
      'mousemove',
      function (evt) {
        if (!isInspectMode || !inspectActive) {
          clearInspectHover();
          return;
        }
        var resolved = resolveInspectPickTarget(evt.clientX, evt.clientY);
        if (!resolved || !resolved.el) {
          clearInspectHover();
          return;
        }
        if (lastInspectHoverEl !== resolved.el) {
          if (lastInspectHoverEl && lastInspectHoverEl.classList) {
            lastInspectHoverEl.classList.remove('jt-inspect-hover');
          }
          lastInspectHoverEl = resolved.el;
          lastInspectHoverEl.classList.add('jt-inspect-hover');
        }
        var rawPath =
          resolved.el.getAttribute('data-jt-path') ||
          resolved.el.getAttribute('data-jt-img-path') ||
          resolved.el.getAttribute('data-jt-bg-path');
        var canon = rawPath ? canonicalizeInspectPath(rawPath) : '';
        var isAlready = Boolean(canon && inspectSelectedSet[canon]);
        var tip = ensureInspectTooltip();
        if (tip) {
          var kindLabel = resolved.kind === 'image' ? 'Foto' : 'Teks';
          tip.textContent = isAlready
            ? '✓ ' + kindLabel + ' dipilih · klik untuk hapus'
            : kindLabel + ' · klik untuk pilih';
          tip.style.background = isAlready
            ? 'rgba(5, 150, 105, 0.96)'
            : 'rgba(17, 24, 39, 0.94)';
          tip.style.display = 'block';
          var x = evt.clientX + 12;
          var y = evt.clientY + 14;
          var maxX = (global.innerWidth || 800) - 210;
          var maxY = (global.innerHeight || 600) - 34;
          if (x > maxX) x = Math.max(8, evt.clientX - 180);
          if (y > maxY) y = Math.max(8, evt.clientY - 30);
          tip.style.left = x + 'px';
          tip.style.top = y + 'px';
        }
      },
      true
    );

    document.addEventListener(
      'mouseleave',
      function () {
        clearInspectHover();
      },
      true
    );

    document.addEventListener(
      'click',
      function (evt) {
        if (!isInspectMode || !inspectActive) return;
        tagEditableNodesByData(activeBridgeInvitation || inv || {});
        var resolved = resolveInspectPickTarget(evt.clientX, evt.clientY);
        if (!resolved || !resolved.el) return;
        var field = buildInspectFieldFromEl(resolved);
        if (!field) return;
        evt.preventDefault();
        evt.stopPropagation();
        if (evt.stopImmediatePropagation) evt.stopImmediatePropagation();
        highlightInspectTarget(field.path);
        try {
          if (global.parent && global.parent !== global) {
            global.parent.postMessage(
              {
                type: 'jigsatech:inspect-toggle-field',
                path: field.path,
                field: field,
              },
              global.location.origin
            );
          }
        } catch (_err) {}
      },
      true
    );

    global.addEventListener('message', function (event) {
      if (event.origin !== global.location.origin) return;
      var payload = event.data;
      if (!payload || !payload.type) return;
      if (payload.type === 'jigsatech:inspect-highlight') {
        highlightInspectTarget(payload.path || '');
      } else if (payload.type === 'jigsatech:inspect-request') {
        tagEditableNodesByData(activeBridgeInvitation || inv || {});
        collectInspectableFields();
      } else if (payload.type === 'jigsatech:inspect-mode') {
        inspectActive = Boolean(payload.active);
        if (document.body) {
          document.body.classList.toggle('jt-inspect-active', inspectActive);
        }
        if (!inspectActive) clearInspectHover();
        else tagEditableNodesByData(activeBridgeInvitation || inv || {});
      } else if (payload.type === 'jigsatech:inspect-selected') {
        inspectSelectedSet = {};
        if (Array.isArray(payload.paths)) {
          for (var i = 0; i < payload.paths.length; i++) {
            var pKey = String(payload.paths[i] || '').trim();
            if (pKey) inspectSelectedSet[canonicalizeInspectPath(pKey)] = true;
          }
        }
        tagEditableNodesByData(activeBridgeInvitation || inv || {});
        syncInspectSelectedClasses();
      }
    });
  }

  function escapeRegexLiteral(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function applyOriginalCase(orig, replacement) {
    if (!orig || !replacement) return replacement || '';
    if (orig === orig.toUpperCase() && /[A-Z]/.test(orig) && !/[a-z]/.test(orig)) {
      return replacement.toUpperCase();
    }
    return replacement;
  }

  function isGuestOrWishProtectedNode(el) {
    if (!el || el.nodeType !== 1) return false;
    var id = String(el.id || '').toLowerCase();
    if (
      id === 'guest-name' ||
      id === 'coverguestname' ||
      id === 'cover-guest-name' ||
      id === 'rsvp-name' ||
      id === 'rsvpname'
    ) {
      return true;
    }
    if (el.hasAttribute && (el.hasAttribute('data-guest-name') || el.hasAttribute('data-nk-f') || el.hasAttribute('data-jt-path'))) {
      return true;
    }
    if (el.closest) {
      if (
        el.closest(
          '.rsvpkit-response-feed, .rsvpkit-feed-item, .rsvpkit-feed-name, .rsvpkit-feed-comment, .guest-name-display, [data-guest-name], [data-nk-f], [data-jt-path], #wishes-list, #rsvp-list, .wishes-list, .wish-list'
        )
      ) {
        return true;
      }
    }
    return false;
  }

  function extractBaseFullName(fullName) {
    var clean = String(fullName || '').trim();
    if (!clean) return '';
    // Strip trailing academic titles after comma, e.g., "Dina Rahmawati, S.Ds." -> "Dina Rahmawati"
    return clean.split(',')[0].trim();
  }

  function detectOriginalTemplateCouple() {
    if (global.__JT_ORIG_TEMPLATE_COUPLE) {
      return global.__JT_ORIG_TEMPLATE_COUPLE;
    }

    var info = {
      groomNick: '',
      brideNick: '',
      groomFull: '',
      brideFull: '',
      groomIg: '',
      brideIg: '',
      firstIsBride: false,
    };

    var nonNameRe =
      /(syarat|ketentuan|kebijakan|privacy|terms|condition|doa|ucapan|restu|waktu|lokasi|tempat|ayah|ibu|bapak|orang\s*tua|keluarga|sdr|sdri|rekening|kado|hadiah|tamu|undangan|akad|resepsi|bride|groom|mempelai|pria|wanita|putra|putri|simpan|kalender|galeri|cerita|kisah|video|amplop|tanda\s*kasih|hari\s*bahagia|bintang\s*galaksi|layar\s*bioskop|warta\s*cinta|surat\s*segel|kamar\s*nostalgia|langit\s*shinkai|cyberpunk\s*mecha)/i;

    // 1. Inspect known global template config objects (WEDDING_CONFIG, CYBER_CONFIG, WARTA_CONFIG, SHINKAI_CONFIG, NOSTALGIA_CONFIG)
    var cfgNames = ['WEDDING_CONFIG', 'CYBER_CONFIG', 'WARTA_CONFIG', 'SHINKAI_CONFIG', 'NOSTALGIA_CONFIG'];
    for (var i = 0; i < cfgNames.length; i++) {
      var cfg = global[cfgNames[i]];
      if (!cfg || typeof cfg !== 'object') continue;
      var cp = cfg.couple || {};
      var cGroom = cp.groom || {};
      var cBride = cp.bride || {};
      if (!info.groomFull) info.groomFull = String(cGroom.fullName || cGroom.name || '').trim();
      if (!info.brideFull) info.brideFull = String(cBride.fullName || cBride.name || '').trim();
      if (!info.groomNick) info.groomNick = String(cGroom.shortName || cGroom.nickName || cGroom.nickname || '').trim();
      if (!info.brideNick) info.brideNick = String(cBride.shortName || cBride.nickName || cBride.nickname || '').trim();
      if (!info.groomIg) info.groomIg = String(cGroom.instagram || cGroom.instagramHandle || '').replace(/^@/, '').trim();
      if (!info.brideIg) info.brideIg = String(cBride.instagram || cBride.instagramHandle || '').replace(/^@/, '').trim();

      var shortPair = String((cfg.meta && cfg.meta.coupleShort) || cp.shortNames || '').trim();
      var spm = shortPair.match(/^([A-Za-z]{2,20})\s*(?:&|\+|and|dan)\s*([A-Za-z]{2,20})$/i);
      if (spm) {
        var p1 = spm[1].trim();
        var p2 = spm[2].trim();
        var bfLow = info.brideFull.toLowerCase();
        var gfLow = info.groomFull.toLowerCase();
        if (bfLow && bfLow.indexOf(p1.toLowerCase()) === 0) {
          if (!info.brideNick) info.brideNick = p1;
          if (!info.groomNick) info.groomNick = p2;
          info.firstIsBride = true;
        } else if (gfLow && gfLow.indexOf(p1.toLowerCase()) === 0) {
          if (!info.groomNick) info.groomNick = p1;
          if (!info.brideNick) info.brideNick = p2;
          info.firstIsBride = false;
        } else if (bfLow && bfLow.indexOf(p2.toLowerCase()) === 0) {
          if (!info.groomNick) info.groomNick = p1;
          if (!info.brideNick) info.brideNick = p2;
          info.firstIsBride = false;
        } else {
          if (!info.groomNick) info.groomNick = p1;
          if (!info.brideNick) info.brideNick = p2;
        }
      }
      if (!info.groomNick && info.groomFull) {
        info.groomNick = extractBaseFullName(info.groomFull).split(/\s+/)[0] || '';
      }
      if (!info.brideNick && info.brideFull) {
        info.brideNick = extractBaseFullName(info.brideFull).split(/\s+/)[0] || '';
      }
    }

    // 2. Inspect explicit #coverBride / #coverGroom IDs if still missing
    var elCoverBride = document.getElementById('coverBride');
    var elCoverGroom = document.getElementById('coverGroom');
    if (elCoverBride && !info.brideNick) {
      var cbTxt = (elCoverBride.textContent || '').trim();
      if (cbTxt && cbTxt.length <= 24 && !nonNameRe.test(cbTxt)) info.brideNick = cbTxt;
    }
    if (elCoverGroom && !info.groomNick) {
      var cgTxt = (elCoverGroom.textContent || '').trim();
      if (cgTxt && cgTxt.length <= 24 && !nonNameRe.test(cgTxt)) info.groomNick = cgTxt;
    }

    // 3. Fallback: inspect <title> and prominent headings for "First & Second"
    if (!info.groomNick || !info.brideNick) {
      var sources = [String(document.title || '')];
      var heads = document.querySelectorAll('h1, h2, h3');
      for (var h = 0; h < Math.min(heads.length, 12); h++) {
        var ht = (heads[h].textContent || '').replace(/\s+/g, ' ').trim();
        if (ht && ht.length <= 80) sources.push(ht);
      }
      var titlePairRe = /\b([A-Za-z]{2,20})\s*(?:&|\+|and|dan)\s*([A-Za-z]{2,20})\b/i;
      for (var s = 0; s < sources.length; s++) {
        var srcTxt = sources[s];
        if (!srcTxt || nonNameRe.test(srcTxt)) continue;
        var tm = srcTxt.match(titlePairRe);
        if (tm && !nonNameRe.test(tm[1]) && !nonNameRe.test(tm[2])) {
          if (!info.brideNick) info.brideNick = tm[1].trim();
          if (!info.groomNick) info.groomNick = tm[2].trim();
          info.firstIsBride = true;
          break;
        }
      }
    }

    // 4. If full names aren't known yet (e.g. static Elementor HTML), scan headings/paragraphs for full names starting with detected nicknames
    if ((info.brideNick && !info.brideFull) || (info.groomNick && !info.groomFull)) {
      var bLow = info.brideNick.toLowerCase();
      var gLow = info.groomNick.toLowerCase();
      var candidates = document.querySelectorAll('h1, h2, h3, h4, p, strong, span');
      for (var c = 0; c < candidates.length; c++) {
        var cel = candidates[c];
        if (cel.children && cel.children.length > 0) continue;
        if (isSkippedTextElement(cel) || isGuestOrWishProtectedNode(cel)) continue;
        var ct = (cel.textContent || '').replace(/\s+/g, ' ').trim();
        if (!ct || ct.length < 5 || ct.length > 52) continue;
        if (/[&|•·#@:/\d]/.test(ct) || nonNameRe.test(ct)) continue;
        var words = ct.split(/\s+/);
        if (words.length < 2 || words.length > 5) continue;
        var firstW = words[0].toLowerCase();
        if (!info.brideFull && bLow && bLow.length >= 3 && firstW.indexOf(bLow) === 0) {
          info.brideFull = ct;
        } else if (!info.groomFull && gLow && gLow.length >= 3 && firstW.indexOf(gLow) === 0) {
          info.groomFull = ct;
        }
      }
    }

    if (info.groomNick || info.brideNick || info.groomFull || info.brideFull) {
      global.__JT_ORIG_TEMPLATE_COUPLE = info;
    }
    return info;
  }

  function syncKnownGlobalConfigs(data) {
    var couple = (data && data.coupleData) || {};
    var groom = couple.groom || {};
    var bride = couple.bride || {};
    var gNick = String(groom.nickname || '').trim();
    var bNick = String(bride.nickname || '').trim();
    var gFull = String(groom.fullName || gNick).trim();
    var bFull = String(bride.fullName || bNick).trim();
    var gIg = String(groom.instagram || '').replace(/^@/, '').trim();
    var bIg = String(bride.instagram || '').replace(/^@/, '').trim();
    if (!gNick || !bNick) return;

    var pair = gNick + ' & ' + bNick;
    var gInit = gNick.charAt(0).toUpperCase();
    var bInit = bNick.charAt(0).toUpperCase();
    var cfgNames = ['WEDDING_CONFIG', 'CYBER_CONFIG', 'WARTA_CONFIG', 'SHINKAI_CONFIG', 'NOSTALGIA_CONFIG'];
    for (var i = 0; i < cfgNames.length; i++) {
      var cfg = global[cfgNames[i]];
      if (!cfg || typeof cfg !== 'object') continue;
      if (cfg.meta && typeof cfg.meta === 'object') {
        if (typeof cfg.meta.coupleShort === 'string') {
          cfg.meta.coupleShort = applyOriginalCase(cfg.meta.coupleShort, pair);
        }
        if (typeof cfg.meta.monogram === 'string') {
          cfg.meta.monogram = cfg.meta.monogram.indexOf(' ') !== -1 ? gInit + ' & ' + bInit : gInit + '&' + bInit;
        }
      }
      if (cfg.couple && typeof cfg.couple === 'object') {
        if (typeof cfg.couple.shortNames === 'string') cfg.couple.shortNames = pair;
        if (cfg.couple.groom && typeof cfg.couple.groom === 'object') {
          if ('shortName' in cfg.couple.groom) cfg.couple.groom.shortName = gNick;
          if ('nickName' in cfg.couple.groom) cfg.couple.groom.nickName = gNick;
          if ('fullName' in cfg.couple.groom) cfg.couple.groom.fullName = gFull;
          if ('name' in cfg.couple.groom) cfg.couple.groom.name = gFull;
          if (gIg && 'instagram' in cfg.couple.groom) cfg.couple.groom.instagram = '@' + gIg;
          if (gIg && 'instagramHandle' in cfg.couple.groom) cfg.couple.groom.instagramHandle = '@' + gIg;
        }
        if (cfg.couple.bride && typeof cfg.couple.bride === 'object') {
          if ('shortName' in cfg.couple.bride) cfg.couple.bride.shortName = bNick;
          if ('nickName' in cfg.couple.bride) cfg.couple.bride.nickName = bNick;
          if ('fullName' in cfg.couple.bride) cfg.couple.bride.fullName = bFull;
          if ('name' in cfg.couple.bride) cfg.couple.bride.name = bFull;
          if (bIg && 'instagram' in cfg.couple.bride) cfg.couple.bride.instagram = '@' + bIg;
          if (bIg && 'instagramHandle' in cfg.couple.bride) cfg.couple.bride.instagramHandle = '@' + bIg;
        }
      }
    }
  }

  function hydrateGenericTemplateNamesAndDates(data) {
    if (!data || !document.body) return;
    var couple = data.coupleData || {};
    var groom = couple.groom || {};
    var bride = couple.bride || {};
    var events = Array.isArray(data.eventsData) ? data.eventsData : [];

    var gNick = String(groom.nickname || '').trim();
    var bNick = String(bride.nickname || '').trim();
    var gFull = String(groom.fullName || '').trim();
    var bFull = String(bride.fullName || '').trim();
    var gIg = String(groom.instagram || '').replace(/^@/, '').trim();
    var bIg = String(bride.instagram || '').replace(/^@/, '').trim();
    var dateLabel = String(couple.weddingDateLabel || (events[0] && formatIndoDate(events[0].date)) || '').trim();

    // Detect original template placeholder couple names BEFORE mutating DOM/config
    var orig = detectOriginalTemplateCouple();
    syncKnownGlobalConfigs(data);

    // 1. Wedding Date in DOM
    if (dateLabel) {
      var dateRegex = /\b(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i;
      var dayDateRegex = /\b(Senin|Selasa|Rabu|Kamis|Jum['’]?at|Sabtu|Minggu|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,.\s]+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\b/i;
      var numDateRegex = /\b(\d{1,2})\s*([·•./-])\s*(\d{1,2})\s*\2\s*(\d{2,4})\b/;

      var dateCandidates = document.querySelectorAll(
        'h1, h2, h3, h4, h5, h6, p, span, div, time, figcaption, small, li, em, strong'
      );
      for (var d = 0; d < dateCandidates.length; d++) {
        var del = dateCandidates[d];
        if (del.children && del.children.length > 0 && !hasOnlyBrChildren(del)) continue;
        if (isSkippedTextElement(del) || isGuestOrWishProtectedNode(del)) continue;
        if (document.activeElement === del) continue;

        var dTxt = (del.textContent || '').trim();
        if (!dTxt || dTxt.length > 120) continue;

        if (dayDateRegex.test(dTxt) || dateRegex.test(dTxt) || numDateRegex.test(dTxt)) {
          if (!del.getAttribute('data-jt-orig-text')) {
            del.setAttribute('data-jt-orig-text', dTxt);
          }
          var isUpper = dTxt === dTxt.toUpperCase() && /[A-Z]/.test(dTxt);
          var targetDate = isUpper ? dateLabel.toUpperCase() : dateLabel;

          var replaced = dTxt;
          if (dayDateRegex.test(dTxt)) {
            replaced = dTxt.replace(dayDateRegex, targetDate);
          } else if (dateRegex.test(dTxt)) {
            replaced = dTxt.replace(dateRegex, targetDate);
          } else if (numDateRegex.test(dTxt)) {
            replaced = dTxt.replace(numDateRegex, targetDate);
          }

          if (replaced && del.textContent !== replaced) {
            del.textContent = replaced;
          }
          del.setAttribute('data-jt-path', 'coupleData.weddingDateLabel');
          del.setAttribute('data-jt-auto-date', '1');
        }
      }
    }

    // 2. Couple Names in DOM (for custom uploaded ZIP templates: explicit IDs, multi-span headings, config-rendered cards, titles, & static HTML)
    var isUploadedTemplate = String(global.location.pathname || '').indexOf('/uploaded-templates/') === 0;
    if (isUploadedTemplate && ((gNick && bNick) || (gFull && bFull))) {
      var targetGroomNick = gNick || gFull;
      var targetBrideNick = bNick || bFull;
      var targetGroomFull = gFull || gNick;
      var targetBrideFull = bFull || bNick;
      var targetPair = targetGroomNick + ' & ' + targetBrideNick;

      // 2a. Explicit standard IDs used by custom ZIP templates
      var explicitIdMap = {
        coverBride: targetBrideNick,
        coverGroom: targetGroomNick,
        'bride-full-name': targetBrideFull,
        'groom-full-name': targetGroomFull,
        'bride-ig': bIg ? '@' + bIg : '',
        'groom-ig': gIg ? '@' + gIg : '',
        'cover-names': targetPair,
        'nav-names': targetPair,
        'footer-names': targetPair,
      };
      Object.keys(explicitIdMap).forEach(function (eid) {
        var val = explicitIdMap[eid];
        if (!val) return;
        var node = document.getElementById(eid);
        if (!node || document.activeElement === node) return;
        if (node.children && node.children.length > 0) return;
        var curTxt = (node.textContent || '').trim();
        var nextVal = applyOriginalCase(curTxt, val);
        if (node.textContent !== nextVal) {
          node.textContent = nextVal;
        }
      });

      // 2b. Build single-pass longest-first replacement dictionary from detected original placeholder names
      var repPairs = [];
      var seenKeys = {};
      function addReplacement(fromStr, toStr, isWordBoundary) {
        var f = String(fromStr || '').trim();
        var t = String(toStr || '').trim();
        if (!f || !t) return;
        var key = f.toLowerCase();
        if (seenKeys[key]) return;
        if (key === t.toLowerCase()) return;
        if (f.length < 3) return;
        seenKeys[key] = true;
        repPairs.push({ from: f, to: t, word: Boolean(isWordBoundary) });
      }

      var origGroomFullBase = extractBaseFullName(orig.groomFull);
      var origBrideFullBase = extractBaseFullName(orig.brideFull);
      if (orig.groomFull) addReplacement(orig.groomFull, targetGroomFull, false);
      if (orig.brideFull) addReplacement(orig.brideFull, targetBrideFull, false);
      if (origGroomFullBase && origGroomFullBase !== orig.groomFull) {
        addReplacement(origGroomFullBase, targetGroomFull, false);
      }
      if (origBrideFullBase && origBrideFullBase !== orig.brideFull) {
        addReplacement(origBrideFullBase, targetBrideFull, false);
      }
      var gWords = origGroomFullBase.split(/\s+/).filter(Boolean);
      var bWords = origBrideFullBase.split(/\s+/).filter(Boolean);
      if (gWords.length >= 2) {
        addReplacement(gWords[0] + ' ' + gWords[1], targetGroomFull, false);
      }
      if (bWords.length >= 2) {
        addReplacement(bWords[0] + ' ' + bWords[1], targetBrideFull, false);
      }
      if (gWords[0] && gWords[0].length >= 4 && gWords[0].toLowerCase() !== (orig.groomNick || '').toLowerCase()) {
        addReplacement(gWords[0], targetGroomNick, true);
      }
      if (bWords[0] && bWords[0].length >= 4 && bWords[0].toLowerCase() !== (orig.brideNick || '').toLowerCase()) {
        addReplacement(bWords[0], targetBrideNick, true);
      }

      if (orig.groomIg && gIg) addReplacement('@' + orig.groomIg, '@' + gIg, false);
      if (orig.brideIg && bIg) addReplacement('@' + orig.brideIg, '@' + bIg, false);

      if (orig.groomNick && orig.brideNick) {
        var seps = [' & ', '&', ' and ', ' dan ', ' + '];
        for (var sp = 0; sp < seps.length; sp++) {
          var sepStr = seps[sp];
          var targetSep = sepStr === '&' ? '&' : ' & ';
          addReplacement(orig.groomNick + sepStr + orig.brideNick, targetGroomNick + targetSep + targetBrideNick, false);
          addReplacement(orig.brideNick + sepStr + orig.groomNick, targetGroomNick + targetSep + targetBrideNick, false);
        }
        addReplacement('#' + orig.brideNick + orig.groomNick, '#' + targetGroomNick + targetBrideNick, false);
        addReplacement('#' + orig.groomNick + orig.brideNick, '#' + targetGroomNick + targetBrideNick, false);
      }

      var commonWordsGuard = /^(senja|langit|bintang|surat|warta|kamar|layar|kembang|jogja|betawi|jawa|bali|kyoto|hari|jam|doa|ibu|dan|kami|kita|buka|tamu|kota|desa|pura|cinta|kasih|damai|indah|cahaya)$/i;
      if (orig.groomNick && !commonWordsGuard.test(orig.groomNick)) {
        addReplacement(orig.groomNick, targetGroomNick, true);
      }
      if (orig.brideNick && !commonWordsGuard.test(orig.brideNick)) {
        addReplacement(orig.brideNick, targetBrideNick, true);
      }

      repPairs.sort(function (a, b) {
        return b.from.length - a.from.length;
      });

      var combinedRegex = null;
      var lookupMap = {};
      if (repPairs.length > 0) {
        var patternParts = repPairs.map(function (rp) {
          lookupMap[rp.from.toLowerCase()] = rp.to;
          var esc = escapeRegexLiteral(rp.from);
          return rp.word ? '\\b' + esc + '\\b' : esc;
        });
        try {
          combinedRegex = new RegExp(patternParts.join('|'), 'gi');
        } catch (_reErr) {
          combinedRegex = null;
        }
      }

      var multiWordPairRe = null;
      if (orig.groomNick && orig.brideNick) {
        var gEsc = escapeRegexLiteral(orig.groomNick);
        var bEsc = escapeRegexLiteral(orig.brideNick);
        try {
          multiWordPairRe = new RegExp(
            '\\b(?:' +
              gEsc +
              '\\s+[A-Za-z]{2,20}\\s*&\\s*' +
              bEsc +
              '\\s+[A-Za-z]{2,20}|' +
              bEsc +
              '\\s+[A-Za-z]{2,20}\\s*&\\s*' +
              gEsc +
              '\\s+[A-Za-z]{2,20})\\b',
            'gi'
          );
        } catch (_mwErr) {
          multiWordPairRe = null;
        }
      }

      function replaceNamesInString(str) {
        if (!str) return str;
        var out = str;
        if (multiWordPairRe) {
          out = out.replace(multiWordPairRe, function (matched) {
            return applyOriginalCase(matched, targetGroomFull + ' & ' + targetBrideFull);
          });
        }
        if (combinedRegex) {
          out = out.replace(combinedRegex, function (matched) {
            var target = lookupMap[matched.toLowerCase()];
            if (!target) return matched;
            return applyOriginalCase(matched, target);
          });
        }
        return out;
      }

      // 2c. Update document.title
      if (document.title) {
        var nextTitle = replaceNamesInString(document.title);
        if (nextTitle && nextTitle !== document.title) {
          document.title = nextTitle;
        }
      }

      // 2d. Walk text nodes across document.body (safely handles multi-span headings like "RAKA <span class='movie-amp'>&amp;</span> CITRA" and "DINA &amp; FARHAN<br>RESMI BERSATU" without destroying child elements!)
      if ((combinedRegex || multiWordPairRe) && typeof document.createTreeWalker === 'function') {
        var origInitA = (orig.groomNick || '').charAt(0).toUpperCase();
        var origInitB = (orig.brideNick || '').charAt(0).toUpperCase();
        var tgtInitG = targetGroomNick.charAt(0).toUpperCase();
        var tgtInitB = targetBrideNick.charAt(0).toUpperCase();

        var walker = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */, null);
        var textNodes = [];
        var tn;
        while ((tn = walker.nextNode())) {
          var parent = tn.parentElement;
          if (!parent) continue;
          if (isSkippedTextElement(parent) || isGuestOrWishProtectedNode(parent)) continue;
          if (document.activeElement === parent) continue;
          var rawVal = tn.nodeValue;
          if (!rawVal || !rawVal.trim() || rawVal.length > 320) continue;
          textNodes.push(tn);
        }

        for (var ti = 0; ti < textNodes.length; ti++) {
          var node = textNodes[ti];
          var val = node.nodeValue || '';
          var trimmedVal = val.trim();

          if (origInitA && origInitB && trimmedVal.length <= 7) {
            var monoMatch = trimmedVal.match(/^([A-Z])\s*(&)\s*([A-Z])$/);
            if (
              monoMatch &&
              ((monoMatch[1] === origInitA && monoMatch[3] === origInitB) ||
                (monoMatch[1] === origInitB && monoMatch[3] === origInitA))
            ) {
              var spaced = trimmedVal.indexOf(' ') !== -1;
              var nextMono = spaced ? tgtInitG + ' & ' + tgtInitB : tgtInitG + '&' + tgtInitB;
              node.nodeValue = val.replace(trimmedVal, nextMono);
              continue;
            }
          }

          var replacedVal = replaceNamesInString(val);
          if (replacedVal !== val) {
            node.nodeValue = replacedVal;
            if (node.parentElement) {
              node.parentElement.setAttribute('data-jt-auto-names', '1');
            }
          }
        }
      }

      // 2e. Fallback generic pair matcher for any remaining "NameA & NameB" leaf nodes not caught above
      var pairRegex = /\b([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)\s*(&|\+|and|dan|\bwith\b)\s*([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)\b/i;
      var nonNameCheck = /(syarat|ketentuan|kebijakan|privacy|terms|condition|doa|ucapan|restu|waktu|lokasi|tempat|ayah|ibu|bapak|orang\s*tua|keluarga|sdr|sdri|rekening|kado|hadiah|tamu|undangan|akad|resepsi|bride|groom)/i;

      var nameCandidates = document.querySelectorAll(
        'h1, h2, h3, h4, h5, h6, p, span, div, figcaption, a, em, strong'
      );
      for (var n = 0; n < nameCandidates.length; n++) {
        var nel = nameCandidates[n];
        if (nel.children && nel.children.length > 0 && !hasOnlyBrChildren(nel)) continue;
        if (isSkippedTextElement(nel) || isGuestOrWishProtectedNode(nel)) continue;
        if (document.activeElement === nel) continue;

        var nTxt = (nel.textContent || '').trim();
        if (!nTxt || nTxt.length > 120) continue;
        if (nonNameCheck.test(nTxt)) continue;

        var match = nTxt.match(pairRegex);
        if (match) {
          if (!nel.getAttribute('data-jt-orig-text')) {
            nel.setAttribute('data-jt-orig-text', nTxt);
          }

          var firstPart = match[1].trim();
          var sep = match[2].trim();
          var secondPart = match[3].trim();
          var isMultiWord = firstPart.indexOf(' ') !== -1 || secondPart.indexOf(' ') !== -1;

          var repGroom = isMultiWord && gFull ? gFull : targetGroomNick;
          var repBride = isMultiWord && bFull ? bFull : targetBrideNick;
          var replacementPair = repGroom + ' ' + sep + ' ' + repBride;

          var isUpperPair = match[0] === match[0].toUpperCase() && /[A-Z]/.test(match[0]);
          if (isUpperPair) {
            replacementPair = replacementPair.toUpperCase();
          }

          var nReplaced = nTxt.replace(match[0], replacementPair);
          if (nReplaced && nel.textContent !== nReplaced) {
            if (hasOnlyBrChildren(nel)) {
              // Preserve <br> structure inside headings like "DINA & FARHAN<br>RESMI BERSATU"
              var childNodes = nel.childNodes;
              for (var ci = 0; ci < childNodes.length; ci++) {
                if (childNodes[ci].nodeType === 3 && pairRegex.test(childNodes[ci].nodeValue || '')) {
                  childNodes[ci].nodeValue = (childNodes[ci].nodeValue || '').replace(pairRegex, replacementPair);
                }
              }
            } else {
              nel.textContent = nReplaced;
            }
          }
          nel.setAttribute('data-jt-auto-names', '1');
          nel.setAttribute('data-jt-structured', '1');
        }
      }
    }
  }

  function hydrateCustomZipTemplate() {
    var curInv = isInspectMode ? null : activeBridgeInvitation || getCachedInvitation();
    function applyData(data) {
      if (!data) return;
      activeBridgeInvitation = data;
      syncMusicPolicy(data);
      var couple = data.coupleData || {};
      var groom = couple.groom || {};
      var bride = couple.bride || {};
      var guest = guestParam || 'Tamu Kehormatan';

      global.JIGSA_DATA = {
        slug: slug,
        guestName: guest,
        invitation: data,
        submitRsvp: postRsvpToServer,
      };

      var map = {
        'guest-name': guest,
        'groom-nickname': groom.nickname || '',
        'groom-fullname': groom.fullName || '',
        'bride-nickname': bride.nickname || '',
        'bride-fullname': bride.fullName || '',
        'couple-names':
          groom.nickname && bride.nickname ? groom.nickname + ' & ' + bride.nickname : '',
        'wedding-date': couple.weddingDateLabel || '',
        city: couple.city || '',
        quote: couple.openingQuote || '',
        'quote-source': couple.quoteSource || '',
      };

      Object.keys(map).forEach(function (key) {
        if (!map[key]) return;
        var nodes = document.querySelectorAll('[data-jigsatech="' + key + '"]');
        for (var i = 0; i < nodes.length; i++) {
          nodes[i].textContent = map[key];
        }
      });

      if (guestParam) {
        var guestNodes = document.querySelectorAll('[data-guest-name], .guest-name-display');
        for (var g = 0; g < guestNodes.length; g++) {
          guestNodes[g].textContent = guestParam;
        }
      }

      // Hydrate custom uploaded ZIP template engines (NikahKit, jt-* estate, & generic names/dates)
      hydrateNikahKitTemplate(data);
      hydrateJtEstateTemplate(data);
      hydrateGenericTemplateNamesAndDates(data);
      tagEditableNodesByData(data);

      try {
        global.dispatchEvent(
          new CustomEvent('jigsatech:ready', { detail: global.JIGSA_DATA })
        );
      } catch (_e) {
        // Ignore CustomEvent error on older browsers
      }
    }

    activeApplyFn = applyData;

    if (isInspectMode) {
      return;
    }

    if (curInv) {
      applyData(curInv);
      global.setTimeout(function () {
        applyData(activeBridgeInvitation || curInv);
      }, 150);
      global.setTimeout(function () {
        applyData(activeBridgeInvitation || curInv);
      }, 500);
    } else if (slug) {
      var isPreviewParam = params.get('preview') === '1';
      var invEndpoint = isPreviewParam
        ? '/api/client/preview/' + encodeURIComponent(slug)
        : '/api/public/invitations/' + encodeURIComponent(slug);
      fetch(invEndpoint, isPreviewParam ? { credentials: 'include' } : undefined)
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .then(function (payload) {
          if (payload && payload.invitation) {
            applyData(payload.invitation);
            global.setTimeout(function () {
              applyData(activeBridgeInvitation || payload.invitation);
            }, 250);
          }
        })
        .catch(function () {});
    }
  }

  function bootAll() {
    installLiveModalEnhancer();
    hydrateCustomZipTemplate();
    installInlineEditBridge();
    installInspectBridge();
    try {
      tagEditableNodesByData(activeBridgeInvitation || inv);
    } catch (_err) {}
    if (isInspectMode) {
      global.setTimeout(function () {
        tagEditableNodesByData(activeBridgeInvitation || inv);
        syncInspectSelectedClasses();
      }, 250);
      global.setTimeout(function () {
        tagEditableNodesByData(activeBridgeInvitation || inv);
        syncInspectSelectedClasses();
      }, 900);
    }
    global.addEventListener('load', function () {
      var cur = isInspectMode ? null : activeBridgeInvitation || inv;
      if (!isInspectMode) {
        if (typeof hydrateMinimalistLive === 'function') hydrateMinimalistLive(cur);
        if (typeof hydrateAdventureLive === 'function') hydrateAdventureLive(cur);
        if (typeof hydrateEditorialLive === 'function') hydrateEditorialLive(cur);
        if (typeof hydrateStageLive === 'function' && activeStage) hydrateStageLive();
        if (typeof activeApplyFn === 'function') activeApplyFn(cur);
      }
      try {
        tagEditableNodesByData(cur);
      } catch (_err) {}
      if (isInspectMode) {
        syncInspectSelectedClasses();
      }
    });
    try {
      if (global.parent && global.parent !== global) {
        global.parent.postMessage(
          { type: 'jigsatech:bridge-ready', slug: slug },
          global.location.origin
        );
      }
    } catch (_err) {
      // Cross-origin fallback ignored
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootAll);
  } else {
    bootAll();
  }
})(window);
