// ============================================================
// SCROLLANIMASJONER – DESKTOP
//
// Alle designinnstillinger ligger i style.css.
// Denne filen trenger normalt ikke endres.
// ============================================================


// ========================================
// 1. ELEMENTER
// ========================================

const root = document.documentElement;
const navigation = document.querySelector(".navigation");
const stickyHeader = document.querySelector(".sticky-header");


// ========================================
// 2. HENT INNSTILLINGER FRA CSS
// ========================================

let scrollDistance;
let leafFadeDistance;
let introFadeDistance;

let finalNameScale;
let finalDateScale;
let finalLeafScale;

function readSettings() {

    const settings = getComputedStyle(root);

    // Leser pikselverdier fra CSS

    scrollDistance = Math.max(
        1,
        parseFloat(settings.getPropertyValue("--scroll-distance"))
    );

    leafFadeDistance = Math.max(
        1,
        parseFloat(settings.getPropertyValue("--leaf-fade-distance"))
    );

    introFadeDistance = Math.max(
        1,
        parseFloat(settings.getPropertyValue("--intro-fade-distance"))
    );

    // Gjør prosentverdier om til desimaltall

    finalNameScale = parseFloat(
        settings.getPropertyValue("--names-after-scroll")
    ) / 100;

    finalDateScale = parseFloat(
        settings.getPropertyValue("--date-after-scroll")
    ) / 100;

    finalLeafScale = parseFloat(
        settings.getPropertyValue("--bottom-leaves-after-scroll")
    ) / 100;
}


// ========================================
// 3. SCROLLANIMASJONER
// ========================================

let lastScroll = -1;

function updateScroll() {

    const scroll = Math.max(0, window.scrollY);

    const animationEnd = Math.max(
        scrollDistance,
        leafFadeDistance,
        introFadeDistance
    );

    const limitedScroll = Math.min(scroll, animationEnd);

    // Unngår unødvendige oppdateringer
    // når animasjonen er ferdig.

    if (limitedScroll === lastScroll) return;

    lastScroll = limitedScroll;

    const progress = Math.min(
        limitedScroll / scrollDistance,
        1
    );


    // Vilde & Håvard

    const nameScale =
        1 - progress * (1 - finalNameScale);


    // Dato og sted

    const dateScale =
        1 - progress * (1 - finalDateScale);


    // Nedre blader

    const leafScale =
        1 - progress * (1 - finalLeafScale);


    // Øvre blader

    const topOpacity =
        1 - Math.min(
            limitedScroll / leafFadeDistance,
            1
        );


    // Vi skal gifte oss

    const introOpacity =
        1 - Math.min(
            limitedScroll / introFadeDistance,
            1
        );


    // Sender verdiene til CSS

    root.style.setProperty(
        "--scroll-progress",
        progress
    );

    root.style.setProperty(
        "--name-scale",
        nameScale
    );

    root.style.setProperty(
        "--date-scale",
        dateScale
    );

    root.style.setProperty(
        "--leaf-scale",
        leafScale
    );

    root.style.setProperty(
        "--top-opacity",
        topOpacity
    );

    root.style.setProperty(
        "--intro-opacity",
        introOpacity
    );
}


// ========================================
// 4. EFFEKTIV SCROLLHÅNDTERING
// ========================================

let ticking = false;

window.addEventListener("scroll", () => {

    if (!ticking) {

        ticking = true;

        requestAnimationFrame(() => {

            updateScroll();

            ticking = false;
        });
    }

}, { passive: true });


// ========================================
// 5. STICKY POSISJON
// ========================================

function updateStickyPosition() {

    const navHeight = navigation.offsetHeight;

    root.style.setProperty(
        "--nav-height",
        navHeight + "px"
    );

    root.style.setProperty(
        "--header-height",
        navHeight + stickyHeader.offsetHeight + "px"
    );
}

const headerObserver = new ResizeObserver(
    updateStickyPosition
);

headerObserver.observe(navigation);
headerObserver.observe(stickyHeader);


// ========================================
// 6. ENDRING AV VINDUSSTØRRELSE
// ========================================

window.addEventListener("resize", () => {

    readSettings();

    lastScroll = -1;

    updateScroll();
    updateStickyPosition();

});


// ========================================
// 7. INITIALISERING
// ========================================

readSettings();
updateStickyPosition();
updateScroll();