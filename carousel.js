/* =========================================================
   carousel.js — v4
   - إضافة: banner5 (Champions Cup)
========================================================= */

const carouselSlides = [
    { image: './banner1.webp', tab: 'standings',  alt: 'STANDINGS' },
    { image: './banner2.webp', tab: 'fixtures',   alt: 'MATCHES' },
    { image: './banner3.webp',     tab: 'totw',       alt: 'TOTW' },
    { image: './banner4.webp', tab: 'stats',      alt: 'STATISTICS' },
    { image: './banner5.webp',     tab: 'champions',  alt: 'كأس Goat' },
    { image: './banner6.webp',     tab: 'cup',        alt: 'GOAT LEAGUE' }
];

let carouselIndex = 0;
let carouselTimer = null;
let touchStartX = 0;
let touchEndX = 0;
let carouselReady = false;

const CAROUSEL_INTERVAL = 5000;
const SWIPE_THRESHOLD = 50;

function preloadBanners() {
    carouselSlides.forEach(function(s, i) {
        if (i === 0) return;
        setTimeout(function() { var im = new Image(); im.decoding = 'async'; im.src = s.image; }, 300 * i);
    });
}

function buildCarousel() {
    const track = document.getElementById('carouselTrack');
    const dots = document.getElementById('carouselDots');

    if (!track || !dots) return;

    track.innerHTML = '';
    dots.innerHTML = '';

    preloadBanners();
    carouselSlides.forEach(function(slide, index) {
        const item = document.createElement('div');
        item.className = 'carousel-slide' + (index === 0 ? ' active' : '');

        const img = document.createElement('img');
        img.src = slide.image;
        img.alt = slide.alt;
        img.loading = 'eager';
        img.width = 1400; img.height = 466;
        img.decoding = 'async';
        if (index === 0) img.fetchPriority = 'high';

        img.onerror = function() {
            console.error('[Carousel] Image not found:', slide.image);
            this.style.display = 'none';
            const parent = this.parentElement;
            if (parent && !parent.querySelector('.carousel-fallback')) {
                const fallback = document.createElement('div');
                fallback.className = 'carousel-fallback';
                fallback.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#2D1B4E 0%,#5B21B6 100%);color:#fff;font-weight:900;font-size:clamp(20px,5vw,36px);letter-spacing:3px;text-transform:uppercase;text-shadow:0 4px 15px rgba(0,0,0,.6);text-align:center;padding:20px;';
                fallback.textContent = slide.alt || 'BANNER';
                parent.appendChild(fallback);
            }
        };

        item.appendChild(img);

        item.addEventListener('click', function() {
            if (typeof switchTab === 'function') {
                switchTab(slide.tab);
            } else {
                console.warn('[Carousel] switchTab not available');
            }
        });

        track.appendChild(item);

        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'carousel-dot' + (index === 0 ? ' active' : '');

        dot.addEventListener('click', function(event) {
            event.stopPropagation();
            goToCarousel(index);
            startCarousel();
        });

        dots.appendChild(dot);
    });

    carouselReady = true;
}

function goToCarousel(index) {
    if (!carouselSlides.length) return;

    carouselIndex = (index + carouselSlides.length) % carouselSlides.length;

    const slides = document.querySelectorAll('.carousel-slide');
    const dots = document.querySelectorAll('.carousel-dot');

    slides.forEach(function(slide, i) {
        slide.classList.toggle('active', i === carouselIndex);
    });

    dots.forEach(function(dot, i) {
        dot.classList.toggle('active', i === carouselIndex);
    });
}

function nextCarousel() {
    if (!carouselReady) return;
    goToCarousel(carouselIndex + 1);
}

function startCarousel() {
    if (carouselTimer) clearInterval(carouselTimer);
    carouselTimer = setInterval(nextCarousel, CAROUSEL_INTERVAL);
}

function stopCarousel() {
    if (carouselTimer) {
        clearInterval(carouselTimer);
        carouselTimer = null;
    }
}

function setupCarouselTouch() {
    const carousel = document.getElementById('carousel');
    if (!carousel) return;

    carousel.addEventListener('touchstart', function(event) {
        if (event.changedTouches && event.changedTouches.length) {
            touchStartX = event.changedTouches[0].screenX;
        }
        stopCarousel();
    }, { passive: true });

    carousel.addEventListener('touchend', function(event) {
        if (event.changedTouches && event.changedTouches.length) {
            touchEndX = event.changedTouches[0].screenX;
        }

        const difference = touchEndX - touchStartX;

        if (Math.abs(difference) > SWIPE_THRESHOLD) {
            if (difference < 0) {
                nextCarousel();
            } else {
                goToCarousel(carouselIndex - 1);
            }
        }

        startCarousel();
    }, { passive: true });
}

/* إيقاف/استئناف عند تغيير التبويب */
document.addEventListener('visibilitychange', function() {
    if (document.hidden) {
        stopCarousel();
    } else if (carouselReady) {
        startCarousel();
    }
});

/* احترام تفضيل تقليل الحركة */
if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.__carouselAutoStart = false;
} else {
    window.__carouselAutoStart = true;
}
