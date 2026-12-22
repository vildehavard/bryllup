
/* ========================================
   1. TILKOBLING TIL SUPABASE
   ======================================== */

const supabaseUrl = "https://cxqobweieykujztyvobz.supabase.co";

const supabaseKey = "sb_publishable_RGIhbcP0XcSkPUONHM4XnQ_FFQBVxEp";

const db = window.supabase.createClient(
    supabaseUrl,
    supabaseKey
);


/* ========================================
   2. HENT HTML-ELEMENTER
   ======================================== */

const form = document.getElementById("rsvp-form");
const guestList = document.getElementById("guest-list");
const guestTemplate = document.getElementById("guest-template");

const addGuestButton = document.getElementById("add-guest");
const submitButton = document.getElementById("submit-button");

const messageInput = document.getElementById("message");
const responseSummary = document.getElementById("response-summary");
const formError = document.getElementById("form-error");

const confirmation = document.getElementById("confirmation");
const confirmationTitle = document.getElementById("confirmation-title");
const confirmationMessage = document.getElementById("confirmation-message");
const confirmationSummary = document.getElementById("confirmation-summary");

/* Sender besøkende tilbake til riktig forside */
document.getElementById("home-button").addEventListener("click", function(event) {
    event.preventDefault();

    /* Sjekker om skjermen er mobil eller desktop */
    if (window.matchMedia("(max-width: 768px)").matches) {
        window.location.href = "../MOBIL/index.html";
    } else {
        window.location.href = "../DESKTOP/index.html";
    }
});

let guestCounter = 0;
let isSubmitting = false;

const maxGuests = 20;


/* ========================================
   3. TEKST FOR SVARALTERNATIVER
   ======================================== */

const statusLabels = {
    both: "Kjem begge dagar",
    saturday: "Kjem kun laurdag",
    declined: "Kan diverre ikkje komma"
};

// Visningsnavn for allergier og mathensyn

const dietaryLabels = {
    gluten: "Gluten",
    melkeprotein: "Melkeprotein",
    laktose: "Laktose",
    egg: "Egg",
    notter: "Nøtter",
    peanotter: "Peanøtter",
    fisk: "Fisk",
    skalldyr: "Skalldyr",
    soya: "Soya",
    sesam: "Sesam",
    vegetar: "Vegetar",
    vegan: "Vegan"
};

/* ========================================
   4. OPPRETT GJESTEKORT
   ======================================== */

function addGuest() {

    if (isSubmitting) return;

    if (guestList.children.length >= maxGuests) return;

    guestCounter++;

    const card = guestTemplate.content
        .firstElementChild.cloneNode(true);

    const guestId = guestCounter;

    const nameInput = card.querySelector(".guest-name");
    const nameLabel = card.querySelector(".name-label");

    const dietaryInput = card.querySelector(".guest-dietary");
    const dietaryLabel = card.querySelector(".dietary-label");
    const dietarySection = card.querySelector(".dietary-section");

    const radioButtons = card.querySelectorAll(
        'input[type="radio"]'
    );

    const removeButton = card.querySelector(".remove-guest");


    // Gir hvert felt en unik ID

    nameInput.id = `guest-name-${guestId}`;
    nameLabel.htmlFor = nameInput.id;

    dietaryInput.id = `guest-dietary-${guestId}`;
    dietaryLabel.htmlFor = dietaryInput.id;


    // Hver gjest får sin egen gruppe med svaralternativer

    radioButtons.forEach(radio => {

        radio.name = `attendance-${guestId}`;

        radio.addEventListener("change", () => {

            const selected = card.querySelector(
                'input[type="radio"]:checked'
            );

            // Viser mathensyn dersom gjesten kommer

            dietarySection.hidden =
                !selected || selected.value === "declined";

            updateSummary();

        });

    });


    // Oppdaterer oppsummeringen mens gjesten skriver

    nameInput.addEventListener("input", updateSummary);
    dietaryInput.addEventListener("input", updateSummary);

    // Oppdaterer oppsummeringen når mathensyn velges

card.querySelectorAll('input[type="checkbox"]')
    .forEach(checkbox => {

        checkbox.addEventListener("change", updateSummary);

    });

    // Fjerner gjestekortet

    removeButton.addEventListener("click", () => {

        if (isSubmitting) return;

        card.remove();

        updateGuestTitles();
        updateSummary();

    });


    // Legger kortet inn i skjemaet

    guestList.appendChild(card);

    updateGuestTitles();
    updateSummary();

}


/* ========================================
   5. OPPDATER NUMMERERING AV GJESTER
   ======================================== */

function updateGuestTitles() {

    const cards = guestList.querySelectorAll(".guest-card");

    cards.forEach((card, index) => {

        const title = card.querySelector(".guest-title");
        const removeButton = card.querySelector(".remove-guest");

        if (index === 0) {

            title.textContent = "Ditt svar";
            removeButton.hidden = true;

        } else {

            title.textContent = `Gjest ${index + 1}`;
            removeButton.hidden = false;

        }

    });

    addGuestButton.hidden = cards.length >= maxGuests;

}


/* ========================================
   6. HENT INFORMASJON FRA SKJEMAET
   ======================================== */

function getGuests() {

    const cards = guestList.querySelectorAll(".guest-card");

    return Array.from(cards).map(card => {

        const name = card.querySelector(".guest-name")
            .value.trim().replace(/\s+/g, " ");

        const selected = card.querySelector(
            'input[type="radio"]:checked'
        );

        const status = selected ? selected.value : "";

        const dietary = card.querySelector(".guest-dietary")
            .value.trim();


        // Henter alle avkryssede mathensyn

    const dietaryOptions = Array.from(
        card.querySelectorAll('input[type="checkbox"]:checked')
        ).map(checkbox => checkbox.value);


       return {

    full_name: name,

    status: status,

    // Avkryssede allergier og mathensyn

    dietary_options:
        status === "declined" ? [] : dietaryOptions,

    // Eventuell utdypende informasjon

    dietary_requirements:
        status === "declined" ? "" : dietary

};
    });

}


/* ========================================
   7. LAG OPPSUMMERING
   ======================================== */

function renderSummary(container, guests, message) {

    container.replaceChildren();

    let hasContent = false;

    guests.forEach((guest, index) => {

        // Hopper over helt tomme gjestekort

        if (!guest.full_name && !guest.status) return;

        hasContent = true;

        const entry = document.createElement("div");
        entry.className = "summary-entry";


        // Navn

        const name = document.createElement("span");
        name.className = "summary-name";

        name.textContent = guest.full_name ||
            (index === 0 ? "Ditt svar" : `Gjest ${index + 1}`);


        // Svar

        const status = document.createElement("span");
        status.className = "summary-status";

        status.textContent = statusLabels[guest.status] ||
            "Svar ikke valgt";


        entry.append(name, status);


        // Eventuelle mathensyn

       // Eventuelle allergier og mathensyn

if (guest.status !== "declined") {

    // Viser avkryssede alternativer

    if (guest.dietary_options.length > 0) {

        const dietary = document.createElement("span");

        dietary.className = "summary-dietary";

        const labels = guest.dietary_options.map(
            option => dietaryLabels[option] || option
        );

        dietary.textContent =
            `Mathensyn: ${labels.join(", ")}`;

        entry.appendChild(dietary);

    }

    // Viser eventuell utdypende informasjon

    if (guest.dietary_requirements) {

        const details = document.createElement("span");

        details.className = "summary-dietary";

        details.textContent =
            `Annet: ${guest.dietary_requirements}`;

        entry.appendChild(details);

    }

}

        container.appendChild(entry);

    });


    // Vises dersom skjemaet er tomt

    if (!hasContent) {

        const empty = document.createElement("p");

        empty.className = "summary-empty";

        empty.textContent =
            "Svara dine vil visast her etter kvart som du fyllar ut skjemaet.";
        container.appendChild(empty);

    }


    // Eventuell melding til brudeparet

    if (message) {

        const messageSection = document.createElement("div");
        messageSection.className = "summary-message";

        const heading = document.createElement("strong");
        heading.textContent = "Melding til brudeparet";

        const text = document.createElement("p");
        text.textContent = message;

        messageSection.append(heading, text);

        container.appendChild(messageSection);

    }

}


/* ========================================
   8. OPPDATER OPPSUMMERINGEN FORTLØPENDE
   ======================================== */

function updateSummary() {

    const guests = getGuests();
    const message = messageInput.value.trim();

    renderSummary(responseSummary, guests, message);

    hideError();

    // Knappen aktiveres når alle gjester har navn og svar

    const complete = guests.every(guest =>
        guest.full_name && guest.status
    );

    submitButton.disabled = isSubmitting || !complete;

}


/* ========================================
   9. FEILMELDINGER
   ======================================== */

function showError(message) {

    formError.textContent = message;
    formError.hidden = false;

    formError.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

}

function hideError() {

    formError.hidden = true;
    formError.textContent = "";

}


/* ========================================
   10. KONTROLLER INNSENDINGEN
   ======================================== */

/* ========================================
   10. KONTROLLER INNSENDINGEN
   ======================================== */

function validateGuests(guests) {

    for (const guest of guests) {

        // Kontrollerer at navn er fylt ut

        if (!guest.full_name) {

            return "Alle gjester må ha et navn.";

        }


        // Kontrollerer at svar er valgt

        if (!Object.hasOwn(statusLabels, guest.status)) {

            return `Du må velge et svar for ${guest.full_name}.`;

        }

    }

    // Navnetreff og duplikater håndteres i Supabase

    return null;

}


/* ========================================
   11. LÅS SKJEMAET UNDER INNSENDING
   ======================================== */

function setSubmitting(submitting) {

    isSubmitting = submitting;

    form.querySelectorAll(
        "input, textarea, button"
    ).forEach(element => {

        element.disabled = submitting;

    });

    submitButton.textContent = submitting
        ? "Sender svar..."
        : "Send svar";

    form.setAttribute("aria-busy", String(submitting));

    if (!submitting) {

        updateSummary();

    }

}


/* ========================================
   12. SEND RSVP TIL SUPABASE
   ======================================== */

form.addEventListener("submit", async event => {

    event.preventDefault();

    if (isSubmitting) return;

    hideError();

    const guests = getGuests();
    const message = messageInput.value.trim();


    // Kontrollerer skjemaet før innsending

    const validationError = validateGuests(guests);

    if (validationError) {

        showError(validationError);
        return;

    }


    // Låser skjemaet mens svaret sendes

    setSubmitting(true);

    let errorMessage = null;

    try {

        // Kaller databasefunksjonen vi opprettet i Supabase

        const { data, error } = await db.rpc("submit_rsvp", {

            p_guests: guests,
            p_message: message || null

        });


        // Håndterer feil fra databasen

        if (error) {

            throw error;

        }

        if (!data) {

            throw new Error("Manglende bekreftelse");

        }


        // Viser bekreftelse dersom alt er lagret

        showConfirmation(guests, message);

    } catch (error) {

        console.error("RSVP-feil:", error.code || "unknown");

        // P0001 er våre egne feilmeldinger fra databasefunksjonen

        if (error.code === "P0001") {

            errorMessage = error.message;

        } else {

            errorMessage =
                "Vi kunne ikke bekrefte at svaret ble registrert. " +
                "Kontroller internettforbindelsen og prøv igjen. " +
                "Kontakt brudeparet dersom problemet vedvarer.";

        }

    } finally {

        setSubmitting(false);

        if (errorMessage) {

            showError(errorMessage);

        }

    }

});


/* ========================================
   13. BEKREFTELSE ETTER INNSENDING
   ======================================== */

function showConfirmation(guests, message) {

    const attending = guests.filter(guest =>
        guest.status === "both" ||
        guest.status === "saturday"
    );

    confirmationTitle.textContent = "Takk for svaret!";


    // Tilpasser teksten etter hvem som kommer

    if (attending.length === 0) {

        confirmationMessage.textContent =
            "Så synd at det ikkje passar. " +
            "Tusen takk for at du ga oss beskjed.";

    } else if (guests.length === 1) {

        confirmationMessage.textContent =
            "Svaret ditt er registrert. " +
            "Me gledar oss til å feira saman med deg!";

    } else {

        confirmationMessage.textContent =
            "Svarene dikkas er registrert. " +
            "Me gledar oss til feiringa!";

    }


    // Viser de registrerte svarene

    renderSummary(
        confirmationSummary,
        guests,
        message
    );


    // Skjuler skjemaet og introduksjonsteksten

    form.hidden = true;

    document.querySelector(".rsvp-header h2").hidden = true;
    document.querySelector(".intro").hidden = true;


    // Viser bekreftelsen

    confirmation.hidden = false;

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}


/* ========================================
   14. KNAPPER OG HENDELSER
   ======================================== */

addGuestButton.addEventListener("click", () => {

    addGuest();

    const lastCard = guestList.lastElementChild;

    if (lastCard) {

        lastCard.querySelector(".guest-name").focus();

    }

});

messageInput.addEventListener("input", updateSummary);


/* ========================================
   15. START SKJEMAET
   ======================================== */

// Oppretter det første gjestekortet automatisk

addGuest();
