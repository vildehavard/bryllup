
// ========================================
// 1. ELEMENTER
// ========================================

// Henter den faste overskriften
const stickyHeader = document.querySelector(".sticky-header");

// Henter rot-elementet for å oppdatere CSS-variabler
const root = document.documentElement;


// ========================================
// 2. ANIMASJONSINNSTILLINGER
// ========================================

// Antall piksler man scroller før animasjonen er ferdig
const scrollDistance = 100;

// Navnenes størrelse etter scrolling
const finalNameScale = 0.85;

// De nedre bladenes størrelse etter scrolling
const finalLeafScale = 0.80;

// Antall piksler før øvre blader er helt borte
const leafFadeDistance = 60;

// Antall piksler før introduksjonsteksten er borte
const introFadeDistance = 80;


// ========================================
// 3. OPPDATERING VED SCROLLING
// ========================================

function updateScroll() {

    // Henter scrollposisjonen og unngår negative verdier
    const scroll = Math.max(0, window.scrollY);

    // Beregner animasjonens fremdrift fra 0 til 1
    const progress = Math.min(scroll / scrollDistance, 1);


    // ====================================
    // VILDE & HÅVARD
    // ====================================

    // Reduserer navnenes størrelse gradvis
    const nameScale = 1 - progress * (1 - finalNameScale);

    root.style.setProperty("--name-scale", nameScale);


    // ====================================
    // ØVRE BLADER
    // ====================================

    // Reduserer synligheten gradvis
    const topOpacity = 1 - Math.min(scroll / leafFadeDistance, 1);

    root.style.setProperty("--top-opacity", topOpacity);


    // ====================================
    // VI SKAL GIFTE OSS
    // ====================================

    // Reduserer synligheten gradvis
    const introOpacity = 1 - Math.min(scroll / introFadeDistance, 1);

    root.style.setProperty("--intro-opacity", introOpacity);


    // ====================================
    // NEDRE BLADER
    // ====================================

    // Reduserer størrelsen gradvis
    const leafScale = 1 - progress * (1 - finalLeafScale);

    root.style.setProperty("--leaf-scale", leafScale);


    // ====================================
    // BAKGRUNN OVER STICKY HEADER
    // ====================================

    // Kontrollerer om overskriften har nådd stoppunktet
    const currentTop = stickyHeader.getBoundingClientRect().top;
    const stickyTop = parseFloat(getComputedStyle(stickyHeader).top);

    // Hindrer at innhold blir synlig over overskriften
    stickyHeader.classList.toggle(
        "is-stuck",
        currentTop <= stickyTop + 0.5
    );
}


// ========================================
// 4. EFFEKTIV SCROLLHÅNDTERING
// ========================================

// Hindrer unødvendige animasjonsoppdateringer
let ticking = false;

// Oppdaterer animasjonen i takt med nettleserens bilder
window.addEventListener("scroll", () => {

    if (!ticking) {

        requestAnimationFrame(() => {
            updateScroll();
            ticking = false;
        });

        ticking = true;
    }

}, { passive: true });


// Henter navigasjonsmenyen
const navigation = document.querySelector(".navigation");

// Tilpasser overskriftens stoppunkt til menyens høyde
function updateStickyPosition() {
    stickyHeader.style.top = navigation.offsetHeight -25 + "px";
    updateScroll();
}

// Oppdaterer stoppunktet dersom menyens høyde endres
const navigationObserver = new ResizeObserver(updateStickyPosition);

navigationObserver.observe(navigation);

// Setter riktig stoppunkt ved åpning
updateStickyPosition();


// ========================================
// 5. INITIALISERING
// ========================================

// Sørger for riktig animasjonstilstand ved åpning
updateScroll();

