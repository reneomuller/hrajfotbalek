import type { StringsOverlay } from "@/lib/i18n/resolve";

/**
 * Czech.
 *
 * Player-facing copy only. The admin panel, the email templates and the
 * privacy page are deliberately absent — see `lib/i18n/locales.ts` for why
 * each one stays English.
 *
 * WHAT STAYS AS IT IS, in Czech as in every language:
 *   - The brand. "HRAJ FOTBAL" is already Czech and is a name, not a phrase.
 *   - Money. `formatCzk()` renders "200 CZK" everywhere; the amount a player
 *     reads here has to match the amount their banking app shows.
 *   - The payment vocabulary. VS is VS, a QR platba is a QR platba. These are
 *     the words on the Czech banking screen the player is about to open, and
 *     a payment sent with the wrong reference is a payment that arrives
 *     unmatched — the one failure in this product that costs manual work to
 *     undo.
 *
 * Register: the same second-person familiar tone the English uses ("ty", not
 * "vy"). This is a pickup football crew, not a bank.
 */
export const cs: StringsOverlay = {
  story: {
    formatLabel: "Formát",
    durationLabel: "Délka",
    minutes: "{n} min",
  },
  meta: {
    title: "Hraj Fotbal — pickup fotbal v Praze",
    description:
      "Pickup fotbal v Praze, kdykoli a kdekoli. Vyber si zápas, zaber si místo online a přijď hrát — bez týmu, bez závazků. Nové hry každý týden.",
    shareTagline: "Pickup fotbal v Praze",
    passTitle: "Game Pass",
    passDescription:
      "Game Pass: kup Kredity v balíčku a plať za zápas míň. Jeden Kredit je jedno místo v libovolném zápase, platí 60 dní a při včasném zrušení se vrací.",
    gamesDescription:
      "Všechny nadcházející zápasy v Praze na jednom místě: den, hřiště, výkop a volná místa. Vyber si zápas a zaber si místo online během minuty.",
    loginDescription:
      "Přihlas se do Hraj Fotbal e-mailem a heslem nebo přes Google. Tvoje rezervace, Kredity a profil na tebe čekají a další zápas máš na dosah.",
  },

  nav: {
    cta: "Zaber si místo",
    games: "Zápasy",
    logIn: "Přihlásit se",
    homeShort: "Domů",
    pass: "Permanentka",
    myGames: "Moje zápasy",
    profileShort: "Profil",
    primary: "Hlavní navigace",
    profile: "Můj profil",
    home: "Hraj Fotbal — domů",
  },

  // DRAFT — flagged for the standing native-review batch.
  consent: {
    title: "Soubory cookie",
    body: "Používáme cookies. Nezbytné cookies potřebujeme, aby web fungoval (přihlášení, bezpečnost, platby). S tvým souhlasem použijeme i analytické a marketingové cookies, abychom mohli web zlepšovat a měřit reklamu. Souhlas můžeš kdykoli změnit v Nastavení cookies v patičce. Více v {policy}.",
    policyLink: "Zásadách používání cookies",
    acceptAll: "Přijmout vše",
    rejectAll: "Odmítnout vše",
    openSettings: "Nastavení",
    settingsTitle: "Nastavení cookies",
    necessaryTitle: "Nezbytné",
    necessaryBody: "Přihlášení, bezpečnost a platby. Bez nich web nefunguje, proto jsou zapnuté vždy.",
    analyticsTitle: "Analytické",
    analyticsBody: "Google Analytics: jak se web používá, abychom ho mohli zlepšovat.",
    marketingTitle: "Marketingové",
    marketingBody: "Meta Pixel: měření a cílení naší reklamy.",
    alwaysOn: "Vždy zapnuté",
    saveChoice: "Uložit výběr",
    settings: "Nastavení cookies",
  },

  siteFooter: {
    contact: "Kontakt",
    contactTitle: "Ozvi se nám",
  },

  // The operator block's labels are the lawyer's own words (brief item 1.1).
  legal: {
    termsTitle: "Obchodní podmínky",
    privacyTitle: "Zásady zpracování osobních údajů",
    cookiesTitle: "Zásady používání cookies",
    footerNavLabel: "Právní informace",
    czechOnlyNotice: "Tento dokument je v češtině. Právně závazné je české znění.",
    downloadPdf: "Stáhnout podmínky v PDF",
    back: "← Zpět na zápasy",
    emailLabel: "E-mail",
    privacyEmailLabel: "Ochrana osobních údajů",
    otherContactsLabel: "Další kontakty",
    phoneLabel: "Telefon",
  },

  notFound: {
    title: "Tady nic není",
    body: "Tenhle odkaz míří na stránku, která neexistuje — nebo na zápas, který už dávno skončil.",
    cta: "Mrkni, co se hraje →",
  },

  landing: {
    // DRAFT — flagged for the standing native-review batch.
    // Split at the first sentence; the period after line one is drawn in volt
    // by the component, so it is not in the string.
    heroLine1: "Hraj fotbal",
    heroLine2: "Kdykoli. Kdekoli.",
    vision: "Jeden zápas, který se opakuje. Najdi hru, zaber si místo, přijď.",
    scrollHint: "↓ SCROLLUJ",
    steps: [
      { index: "01", title: "Najdi zápas", body: "Zápasy kousek od tebe, každý týden." },
      {
        index: "02",
        title: "Zaber si místo",
        body: "Zajisti si místo zaplacením poplatku. Zbytek zařídíme.",
      },
      { index: "03", title: "Přijď a hraj", body: "Dojdi na hřiště a užij si zápas" },
    ],
    statsGamesLabel: "Zápasů každý týden",
    statsPlayersLabel: "Aktivních hráčů",
    nextMatchesLabel: "Nadcházející zápasy",
    nextMatchesAll: "Všechny zápasy →",
    potmTitle: "Hráč měsíce",
    potmEmpty: "Zatím nikdo — může to být klidně ty.",
    potmHours: "{hours} h na hřišti tenhle měsíc",
    // The lawyer's sentence, verbatim (brief item 1.4).
    community: {
      title: "Přidej se k nám",
      body: "Sleduj naše sítě a neuteče ti nic z dění v komunitě",
    },
    footer: {
      city: "· PRAHA",
    },
  },

  auth: {
    loginTitle: "Přihlášení",
    // DRAFT — flagged for the standing native-review batch.
    loginLede: "E-mail a heslo. Ještě žádné nemáš? Použij odkaz na obnovu.",
    signInSubmit: "Přihlásit se",
    invalidCredentials: "E-mail a heslo spolu nesouhlasí.",
    emailNotConfirmed:
      "Nejdřív potvrď e-mail — otevři odkaz, který jsme ti poslali při registraci.",

    // DRAFT — flagged for the standing native-review batch.
    forgotPasswordLink: "Zapomenuté heslo?",
    resetTitle: "Obnovit heslo",
    resetLede: "Pošleme ti e-mailem šestimístný kód. Zadej ho tady a nastav si nové heslo.",
    resetBackToLogin: "← Zpět na přihlášení",
    forgotPasswordLead: "Zapomněl jsi heslo, nebo sis ho ještě nenastavil?",
    forgotPasswordCta: "Poslat mi kód",

    setPasswordTitle: "Nastav si heslo",
    setPasswordLede: "Jsi přihlášený. Zvol si heslo a příště se obejdeš bez e-mailu.",
    setPasswordSubmit: "Uložit heslo",
    setPasswordSkip: "Teď ne — zůstanu u kódu",
    setPasswordFailed: "Heslo se nepodařilo uložit. Zkus to prosím znovu.",
    emailLabel: "E-mail",
    sendLink: "Poslat odkaz",
    linkSent: "Koukni do schránky — odkaz je na cestě.",
    otpLead: "Nebo zadej 6místný kód z e-mailu:",
    otpLabel: "6místný kód",
    otpSubmit: "Přihlásit se",
    otpInvalid: "Kód nesedí, nebo mu vypršela platnost. Vyžádej si nový.",
    otpMalformed: "Kód má šest číslic.",
    linkExpired: "Platnost odkazu vypršela. Vyžádej si nový.",
    signOut: "Odhlásit se",
    emailInvalid: "Tohle nevypadá jako e-mailová adresa.",
    linkSendFailed: "Odkaz se nepodařilo odeslat. Zkus to prosím znovu.",
    callbackFailed: "Tenhle přihlašovací odkaz je neplatný nebo už byl použitý.",
    callbackErrorTitle: "Přihlášení se nepovedlo",
    callbackRetry: "Vyžádat nový odkaz",
    callbackDetailLabel: "Technický detail",

    signupTitle: "Založ si účet",
    signupLede: "Jeden účet, jedna přezdívka — a jsi v sestavě.",
    signupFinishTitle: "Dokonči profil",
    signupFinishLede: "E-mail je potvrzený. Tohle je poslední krok.",

    passwordLabel: "Heslo",
    passwordHint: "Alespoň 8 znaků",
    passwordTooShort: "Použij alespoň 8 znaků.",

    countryLabel: "Země",
    countryPlaceholder: "Vyber svou zemi",
    countryInvalid: "Vyber prosím zemi ze seznamu.",

    skillLabel: "Jak hraješ?",
    skillHint: "Zobrazí se na profilu. Rezervaci ti to nikdy nezablokuje.",
    skillBeginner: "Začátečník",
    skillIntermediate: "Pokročilý",
    skillAdvanced: "Zkušený",
    skillRequired: "Vyber prosím úroveň.",

    // DRAFT — flagged for the standing native-review batch.
    phoneLabel: "Telefon",
    phoneCountryLabel: "Předvolba",
    phoneRequired: "Potřebujeme telefon, aby se ti organizátor mohl ozvat kvůli zápasu.",
    phoneInvalid: "Telefonní číslo má 3 až 32 znaků.",
    phoneHint: "Vidí ho jen organizátor, a jen u zápasů, které máš zarezervované.",

    legalGroupLabel: "Než začneš",
    tosAgreement: "Seznámil(a) jsem se s {terms} a s {rules} a souhlasím s nimi.",
    tosTermsLink: "Obchodními podmínkami",
    tosRulesLink: "Pravidly komunity a hry",
    privacyHowLink: "Jak zpracováváme tvoje údaje",
    tosRequired: "Pro pokračování prosím potvrď podmínky.",

    emailTaken:
      "Účet s tímto e-mailem už existuje. Přihlas se — nebo použij kód, pokud ještě nemáš heslo.",
    signupFailed: "Účet se nepodařilo založit. Zkus to prosím znovu.",

    verifyTitle: "Potvrď svůj e-mail",
    verifyBody:
      "Poslali jsme odkaz na {email}. Otevři ho a účet je hotový — odkaz funguje na jakémkoli zařízení.",
    verifyHint: "Nic nepřišlo? Zkontroluj spam a pak to zkus znovu.",

    signUp: "Registrace",
    noAccountLead: "Ještě nejsi člen?",
    createAccountCta: "Registrace →",
    haveAccount: "Už máš účet?",
    // DRAFT — flagged for the standing native-review batch.
    googleContinue: "Pokračovat přes Google",
    googleSignUp: "Registrace přes Google",
    googleFailed: "Přihlášení přes Google se nepodařilo spustit. Zkus to prosím znovu.",
    authOr: "nebo",
    noAccount: "Jsi tu poprvé?",
    nicknameLabel: "Přezdívka",
    nicknameHint: "Písmena, číslice, mezery, _ a - · max. 20 znaků",
    nicknameInvalid: "Použij jen písmena, číslice, mezery, _ a - (max. 20 znaků).",
    phoneRefused: "Tohle telefonní číslo nejde použít. Zkus jiné, nebo nám napiš.",
    nicknameTaken: "Tahle přezdívka je zabraná. Zkus jinou.",
    marketingLabel: "Souhlasím se zasíláním marketingových materiálů e-mailem.",
    emailLocaleLabel: "Jazyk e-mailů",
    emailLocaleHint: "V tomto jazyce ti budou chodit potvrzení rezervací a doklady.",
    createAccount: "Založit účet",
  },

  games: {
    listTitle: "Nadcházející zápasy",
    empty: "Zatím žádný zápas na programu.",
    emptyTitle: "Žádné naplánované zápasy",
    emptyBody: "Nové zápasy přibývají každý týden.",
    emptyCta: "Přidej se do WhatsApp skupiny",
    spotsLeftOne: "{n} volné místo",
    spotsLeftFew: "{n} volná místa",
    spotsLeftMany: "{n} volných míst",
    full: "Obsazeno",
    durationMin: "{n} min",
    past: "Odehráno",
    joinWaitlist: "Přidat se do fronty",
    fullNotice: "Zápas je plný — všechna místa jsou zabraná.",
    seeOtherGames: "Další zápasy →",
    onWaitlist: "Jsi ve frontě",
    waitlistJoined: "Jsi ve frontě. Napíšeme ti, jakmile se místo uvolní.",
    waitlistAlready: "Ve frontě na tenhle zápas už jsi.",
    // Round 16 item 11 — DRAFT.
    waitlistLeave: "Odejít z čekací listiny",
    waitlistLeftDone: "Z čekací listiny jsi odešel.",
    waitlistHint:
      "Jakmile se místo uvolní, dozvědí se to všichni ve frontě naráz — dostane ho ten, kdo si ho zabere první.",
    waitlistPosition: "Jsi #{position} ve frontě",
    waitlistConvertTitle: "Zaber uvolněné místo",
    waitlistConvertHint: "Vyber, jak chceš zaplatit, a místo je tvoje.",
    waitlistNotOnList: "Ve frontě na tenhle zápas nejsi.",
    waitlistJoinedTitle: "Jsi ve frontě",
    waitlistSpotOpenTitle: "Uvolnilo se místo",
    waitlistSpotOpenBody:
      "Všichni ve frontě se to dozvěděli naráz. Zaber si ho a je tvoje.",
    waitlistNotOnListTitle: "V téhle frontě nejsi",
    waitlistNotOnListBody:
      "Někdo si místo možná už vzal, nebo ses přihlásil k jinému zápasu.",
    waitlistSeeGame: "Zobrazit zápas",
    rosterTitle: "Sestava",
    rosterEmpty: "Zatím si nikdo nezabral místo",
    // DRAFT — flagged for the standing native-review batch.
    addGuests: {
      title: "Bereš někoho s sebou?",
      body: "Přidej si hosty ke svému místu. Do sestavy se přidají, jakmile dorazí platba.",
      cost: "{amount} za {n}",
      costCredits: "{credits} za {n}",
      guestOne: "1 host",
      guestMany: "{n} hostů",
      payOnline: "Zaplatit online",
      creditOne: "{n} kredit",
      creditFew: "{n} kredity",
      creditMany: "{n} kreditů",
      notEnoughCredit: "Na tolik hostů nemáš dost kreditů",
      capacityFull: "Tahle místa právě padla",
      failed: "Nepovedlo se. Zkus to prosím znovu.",
    },
    cancelGuests: {
      title: "Někdo vypadl?",
      body: "Odeber hosty ze svého místa. Tvoje zůstává — jestli chceš ze zápasu pryč, použij Zrušit.",
      refund: "{credits} se ti vrátí.",
      forfeit: "Do začátku zbývá míň než {hours} h — za odebraného hosta se už nic nevrací.",
      submit: "Odebrat {n}",
      confirm: "Odebrat {n} ze svého místa?",
      confirmLate: "Odebrat {n}? Je po hranici pro vrácení, takže se nic nevrátí.",
      windowClosed: "Tenhle zápas už začal.",
      countInvalid: "Tolik hostů nemáš.",
    },
    cancelled: "Tenhle zápas byl zrušený.",
    notFound: "Takový zápas neexistuje, nebo ještě není zveřejněný.",
    backToGames: "← Všechny zápasy",
    viewGame: "Zobrazit zápas",
    copyLink: "Kopírovat odkaz",
    copyLinkFailed: "Nepodařilo se zkopírovat — podrž adresní řádek.",
    dayFilterAll: "Vše",
    dayToday: "Dnes",
    dayTomorrow: "Zítra",
    dayTomorrowShort: "Zítra",
    rosterReserved: "drží místo",
    rosterConfirmed: "v sestavě",
    filledLabel: "OBSAZENO",
    joinNote: "Jedno ťuknutí a máš místo. Zaplať předem z mobilu.",
    openMap: "OTEVŘÍT MAPU ↗",
    mapAlt: "Mapa místa",
    venuePhotoAlt: "Hřiště {venue}",
    surface: {
      turf: "Umělá tráva",
      grass: "Tráva",
      indoor: "Hala",
      sand: "Písek",
    },
    subsPerTeamOne: "{n} náhradník na tým",
    subsPerTeamFew: "{n} náhradníci na tým",
    subsPerTeamMany: "{n} náhradníků na tým",
    skillLevel: {
      beginner: "Začátečník",
      intermediate: "Pokročilý",
      advanced: "Zkušený",
    },
    skillNotEnforced: "Vítáni jsou všichni — je to vodítko, ne pravidlo.",

    organizerLabel: "Pořadatel",

    yourBookingTitle: "Jsi v sestavě",
    yourBookingHeld: "Místo ti držíme — potvrď ho platbou.",
    yourBookingConfirmed: "Zaplaceno. Uvidíme se na hřišti.",
    yourBookingCash: "Platíš hotově na hřišti.",
    yourBookingPay: "Zaplatit za místo",
    yourBookingManage: "Spravovat rezervaci",

    openMapFull: "Otevřít místo v Mapách",
    organizerRole: "Pořádá tento zápas",
    // DRAFT — flagged for the standing native-review batch.
    // Round 18 item 8 — DRAFT.
    organizerTelegram: "Napsat na Telegramu",
    organizerWhatsApp: "Napsat na WhatsApp",
    organizerWhatsAppMessage: "Ahoj! Dotaz k zápasu {game}.",
    // DRAFT — flagged for the standing native-review batch.
    cardJoinCue: "Hrát",
    availabilityLabel: "Volná místa",
    playersOfCapacity: "{booked} / {capacity} hráčů",
    playersTitle: "Hráči ({count})",
    /*
     * Czech has no possessive apostrophe. "{name} — host {n}" reads as
     * "Karel — guest 2", which is the same fact without inventing a genitive
     * from a free-text nickname the language cannot decline reliably.
     */
    guestOfPlayer: "{name} — host {n}",
    guestNumbered: "Host {n}",
    guestAvatarLabel: "Host",
    gamesPlayedOne: "{n} zápas",
    gamesPlayedFew: "{n} zápasy",
    gamesPlayedMany: "{n} zápasů",
    gamesPlayedNone: "První zápas",
    gameInfoTitle: "Informace o zápase",
    infoWhen: "Kdy",
    infoWhere: "Kde",
    infoFormat: "Formát",
    infoLevel: "Úroveň",
    infoDuration: "Délka",
    // Round 18 item 3 — DRAFT.
    infoLanguage: "Jazyk",
    infoSurface: "Povrch",
    includedTitle: "Co je v ceně",
    pitchAmenitiesTitle: "Vybavení hřiště",
    amenities: {
      bibs: "Rozlišováky",
      gloves: "Brankářské rukavice",
      balls: "Míče",
      water: "Voda",
      drinks: "Nápoje",
      showers: "Sprchy",
      lockers: "Skříňky",
      parking: "Parkování",
      wifi: "Wi-Fi",
      first_aid: "Lékárnička",
    },
    practicalTitle: "Informace o zápase",
    practicalMeetingPoint: "Kde se sejdeme",
    practicalArrival: "Přijď 10 minut před výkopem.",
    practicalDuration: "Délka",
    practicalDurationValue: "{minutes} minut",

    // Round 18 item 6 — DRAFT.
    notesLabel: "Poznámky od organizátora",
    capacityLabel: "Kapacita",
    startsLabel: "Výkop",
    venueLabel: "Kde",
    priceLabel: "Cena",
    alreadyStarted: "Tenhle zápas už začal.",
    inProgress: "Tenhle zápas se právě hraje.",
    playingNow: "Právě se hraje",
    setting: { indoor: "Hala", outdoor: "Venku" },

    urgencyOpen: "Volná místa",
    urgencyLastFew: "Skoro plno",
    urgencyFull: "Plno",

    waitlistTitle: "Fronta",
    waitlistEmpty: "Zatím nikdo nečeká — místo je pořád první ber.",
    waitlistYou: "Ty",
    waitlistCount: "ve frontě",
    onWaitlistBadge: "Čekáš ve frontě",

    nextGameStrip: "Tvůj další zápas",
    nextGameStripCta: "Zobrazit rezervaci →",

    shareWhatsApp: "Sdílet na WhatsAppu",
    shareMessage: "⚽ Fotbal · {when}\n📍 {venue}\n{call} 👉 {url}",
    shareCallOpen: "{spots} – zaber si místo",
    shareCallFull: "Plno – přidej se na čekací listinu",
    shareCallDefault: "Zaber si místo",
  },

  booking: {
    claimSpot: "Zaber si místo",
    logInToClaim: "Přihlas se a zaber si místo",
    signInToClaim: "Přihlas se a rezervuj",
    barPaid: "Zaplaceno",
    barAmountDue: "K úhradě {amount}",
    barKickedOffAt: "Začalo v {time}",
    barCancelled: "Zrušeno",
    barOnWaitlist: "Jsi {n}. na čekačce",
    barOnWaitlistNoPosition: "Jsi na čekačce",
    barCancel: "Zrušit",
    barLabel: "Tvoje místo na tomhle zápase",
    nicknameLabel: "Přezdívka",
    nicknameHint: "Písmena, číslice, mezery, _ a - · max. 20 znaků",
    // "QR platba" is the name of the thing in every Czech banking app.
    payByQr: "Zaplatit QR platbou",
    payByQrHint:
      "Naskenuj QR platbu v bankovní aplikaci. Místo ti držíme, dokud platba nedorazí.",
    // DRAFT — flagged for the standing native-review batch.
    // DRAFT — flagged for the standing native-review batch.
    payWithCredit: "Použít kredit",
    payWithCreditHint: "Použije {seats} kredit(ů), které už máš. Nic neplatíš.",
    payWithCreditNone: "Zatím nemáš žádné kredity.",
    addCredits: "Dobít kredity →",
    payOnline: "Platba online",
    payOnlineHint: "Bezpečně přes Stripe",
    payOnlineComingSoon: "Připravujeme",
    payByCashHint: "Tuhle rezervaci vyřídíš s organizátorem na place.",
    choosePayment: "Jak chceš zaplatit?",
    partyTitle: "Bereš někoho s sebou?",
    partyHint: "Hrají jako tvoji hosté. Jedna rezervace, jedna platba, jedno zrušení.",
    partyJustMe: "Jen já",
    partySeatsOne: "{n} místo",
    partySeatsFew: "{n} místa",
    partySeatsMany: "{n} míst",
    /* Round 33, item 3 — the fourth control's accessible name. */
    partyMore: "Více hostů",
    partyLimited: "Na tomhle hřišti se vejde už jen {n}.",
    partyOnlineQuantity: "Na platební stránce nastav počet na {seats}.",
    awaitingTitle: "Čekáme na tvou platbu",
    awaitingBody:
      "Místo ti držíme {minutes} minut, než platba proběhne. Stránka se sama aktualizuje.",
    awaitingExpiredTitle: "Platba nedorazila",
    awaitingExpiredBody:
      "Platbu jsme včas neviděli, takže se místo vrátilo do zápasu. Pokud je ještě volno, zkus to znovu.",
    awaitingAttentionTitle: "Prověřujeme tvou platbu",
    awaitingAttentionBody:
      "Platba dorazila, ale místo ti nešlo přidělit. Někdo se na to dívá a ozve se ti — neplať znovu.",
    awaitingSeatGone:
      "Zápas se mezitím naplnil, takže není za co platit. Nic jsme ti nestrhli.",
    awaitingRetry: "Zkusit platbu znovu",
    cancelReassuranceKickoff:
      "Zrušit můžeš kdykoli před výkopem — všechno se ti vrátí jako kredit.",
    cancelReassuranceCutoff:
      "Zrušit můžeš až do {hours} h před výkopem — všechno se ti vrátí jako kredit.",
    confirmBooking: "Potvrdit rezervaci",
    confirmWithCredits: "Závazně rezervovat za {credits}",
    termsAgree: "Souhlasím s {terms}.",
    guestsAddedOne: "+{n} host potvrzen",
    guestsAddedFew: "+{n} hosté potvrzeni",
    guestsAddedMany: "+{n} hostů potvrzeno",
    bookingConfirmed: "Rezervace potvrzena",
    reserved: "Místo rezervované",
    confirmed: "Platba potvrzená",
    creditApplied: "Kredit uplatněný",
    amountDue: "K úhradě",
    // DRAFTS — flagged for native review with the slogan pair.
    notEnoughCreditsTitle: "Nemáš dost kreditů",
    notEnoughCreditsBody:
      "Zápas stojí 1 kredit. Pořiď si permanentku a ušetři až {percent} %, nebo zaplať tenhle přes QR.",
    getCredits: "Získat kredity",
    payByQrThisGame: "Zaplatit tenhle zápas přes QR",
    cancelBooking: "Zrušit rezervaci",
    cancelTitle: "Zrušit rezervaci?",
    cancelKeep: "Nechat si místo",
    cancelFailed: "Zrušení se nepovedlo. Rezervaci máš pořád.",
    refundAsCredits: "Do výkopu zbývá víc než {hours} hodin, takže se ti Kredit vrátí.",
    cantMakeIt: "Nemůžu přijít",
    barCantMakeIt: "Nemůžu přijít",
    cantMakeItTitle: "Nemůžeš přijít?",
    cantMakeItConfirm: "Uvolnit místo",
    // DRAFT — flagged for the standing native-review batch.
    refundLostLate:
      "Do výkopu zbývá méně než {hours} hodin, takže se ti tenhle zápas nevrátí do kreditu. Zrušením ale uvolníš místo pro někoho dalšího.",
    cancelConfirm: "Zrušit tuhle rezervaci? Kredity se ti vrátí.",
    cancelled: "Rezervace zrušená",
    addToGoogleCalendar: "Přidat do Google Kalendáře",
    addToOtherCalendar: "Apple nebo jiný kalendář",
    share: "Sdílet",
    coveredByCredit: "Tvůj kredit pokryl celý zápas. Nic neplatíš.",
    coveredBySeed: "Jsi v sestavě. Za tenhle zápas nic neplatíš.",
    backToGame: "← Zpět na zápas",
    bookingNotFound: "Takovou rezervaci jsme nenašli.",
  },

  payment: {
    qrTitle: "Naskenuj a zaplať",
    qrHint: "Otevři bankovní aplikaci a naskenuj QR platbu. Platba se označí sama.",
    account: "Účet",
    variableSymbol: "Variabilní symbol (VS)",
    amount: "Částka",
    paidAlready: "Zaplatil jsem",
    pendingConfirmation: "Čekáme, až organizátor potvrdí tvoji platbu.",

    // Round 15, item 1 — DRAFT, for the native-review batch.
    returnTitle: "Potvrzujeme platbu",
    checkoutTitle: "Zaplať své místo",
    checkoutSeats: "{seats} míst(a) na tomto zápase",
    checkoutCredits: "{credits} kreditů",
    confirmingTitle: "Potvrzujeme tvoji platbu…",
    confirmingBody:
      "Stripe má tvoji platbu. Čekáme, až k nám dorazí potvrzení — obvykle to trvá pár vteřin.",
    slowTitle: "Stále zpracováváme",
    slowBookingBody:
      "Stripe tvoji platbu přijal a zpracovává ji. Rezervaci potvrdíme během chvilky — znovu platit nemusíš.",
    slowPassBody:
      "Stripe tvoji platbu přijal a zpracovává ji. Kredity se objeví během chvilky — znovu platit nemusíš.",
    slowBackToGame: "Zpět na zápas",
    slowBackToGames: "Zpět na zápasy",
    returnUnknownTitle: "Není co potvrzovat",
    returnUnknownBody:
      "K tomuto účtu nečeká žádná platba. Pokud jsi právě zaplatil a tohle se opakuje, své zápasy a kredity najdeš v profilu.",
  },

  profile: {
    // Round 16 improvement pass — DRAFT.
    detailsTitle: "Tvoje údaje",
    editDetails: "Upravit údaje",
    saveProfile: "Uložit profil",
    cancelEdit: "Zrušit",
    displayName: "Zobrazované jméno",
    position: "Preferovaný post",
    positionHint: "Vyber všechny, na kterých hraješ.",
    skillLevel: "Úroveň",
    nationality: "Národnost",
    phone: "Telefon",
    phoneHint: "Vidí ho jen organizátor zápasu, který máš zarezervovaný.",
    email: "E-mail",
    emailChangeHint: "Zavři formulář a e-mail změníš u adresy výše.",
    notSet: "Nevyplněno",
    saved: "Profil uložen",
    saveFailed: "Uložení se nepovedlo. Zkus to prosím znovu.",
    emailPrefsTitle: "Nastavení e-mailů",
    marketingToggle: "Novinky o nových zápasech a nabídkách",
    emailLocaleSaved: "Uloženo",
    positions: {
      gk: "Brankář",
      def: "Obránce",
      mid: "Záložník",
      att: "Útočník",
    },

    // DRAFT — flagged for the standing native-review batch.
    memberSince: "od {date}",

    tabOverview: "Přehled",
    tabGames: "Moje zápasy",

    statGamesOne: "odehraný zápas",
    statGamesFew: "odehrané zápasy",
    statGamesMany: "odehraných zápasů",
    statHoursOne: "hodina na hřišti",
    statHoursFew: "hodiny na hřišti",
    statHoursMany: "hodin na hřišti",
    statVenuesOne: "hřiště",
    statVenuesFew: "hřiště",
    statVenuesMany: "hřišť",
    statMetOne: "potkaný hráč",
    statMetFew: "potkaní hráči",
    statMetMany: "potkaných hráčů",

    // DRAFT — flagged for the standing native-review batch.
    accomplishmentsTitle: "Úspěchy",
    badgesCount: "{earned} z {total}",

    badges: {
      firstGame: "První zápas",
      firstGameHint: "Odehraj jeden zápas",
      regular: "Stálice",
      regularHint: "Odehraj 5 zápasů",
      veteran: "Veterán",
      veteranHint: "Odehraj 20 zápasů",
      explorer: "Průzkumník",
      explorerHint: "Zahraj si na 3 různých hřištích",
      ironLegs: "Železné nohy",
      ironLegsHint: "Stráv na hřišti 10 hodin",
      teamPlayer: "Týmový hráč",
      teamPlayerHint: "Potkej 50 hráčů",
    },
  },

  account: {
    myGamesTitle: "Moje zápasy",
    myGamesLink: "Zobrazit všechny moje zápasy →",
    myGamesEmpty:
      "Zatím sis nezabral místo. Vyber zápas z nástěnky a objeví se tady.",
    myGamesEmptyCta: "Najdi zápas →",
    title: "Můj účet",
    myBookings: "Moje rezervace",
    noBookings: "Zatím žádné rezervace.",
    noBookingsTitle: "Tvoje sestava je prázdná",
    noBookingsBody:
      "Zaber si místo v jakémkoli zápase a objeví se tady i s QR platbou.",
    findAGame: "Najít zápas →",
    creditBalance: "Kredit",
    creditEmpty: "Zatím žádný kredit.",
    showQr: "Zobrazit QR platbu",
    creditHint: "Kredit se automaticky uplatní u další rezervace.",
    historyTitle: "Tvoje historie",
    gamesPlayedLabel: "Odehrané zápasy",
    upcomingTitle: "Nadcházející",
    // Round 16 item 12 — DRAFT.
    waitlistTitle: "Čekací listina",
    pastTitle: "Už odehrané",
    pastEmpty: "Zatím nic odehraného — první zápas se objeví tady.",

    topupTitle: "Dobij si kredity",
    topupLede: "Přidej si kredit teď a na další rezervaci se použije automaticky.",
    topupCta: "Získat permanentku",
    topupAmountLabel: "Částka",
    topupCustomLabel: "Nebo jiná částka (Kč)",
    topupSubmit: "Zobrazit platební QR",
    topupOutOfRange: "Zvol částku mezi 50 a 2000 Kč.",
    topupPendingTitle: "Čekáme na tvoji platbu",
    topupPendingBody:
      "Naskenuj kód v bankovní aplikaci. Kredity ti přistanou, jakmile organizátor potvrdí, že platba dorazila.",
    topupConfirmedTitle: "Tohle dobití už je připsané.",
    topupBackToAccount: "← Zpět na můj účet",

    photoTitle: "Profilová fotka",
    // Round 16 item 15 — DRAFT.
    cropTitle: "Umísti fotku",
    cropHint: "Tažením ji posuň a přibliž tak, aby rámeček vyplnilo to, co chceš.",
    cropZoom: "Přiblížení",
    cropSave: "Použít",
    coverChange: "Změnit pozadí",
    photoUpload: "Nahrát fotku",
    photoReplace: "Vyměnit fotku",
    photoBadType: "Použij JPG, PNG nebo WebP.",
    photoTooBig: "Fotka má přes {mb} MB. Vyber menší.",
    photoUploadFailed: "Fotka se nenahrála. Zkus to znovu.",
    photoUploading: "Nahrávám fotku…",

    securityTitle: "Přihlášení a zabezpečení",

    changePasswordTitle: "Změnit heslo",
    currentPasswordLabel: "Současné heslo",
    newPasswordLabel: "Nové heslo",
    changePasswordSubmit: "Změnit heslo",
    changePasswordDone: "Heslo změněno.",
    currentPasswordWrong:
      "Tohle není tvoje současné heslo. Pokud sis žádné nenastavil, odhlas se a použij kód z e-mailu.",

    changeEmailTitle: "Změnit e-mail",
    newEmailLabel: "Nový e-mail",
    changeEmailSubmit: "Poslat potvrzení",
    changeEmailHint:
      "Potvrzení pošleme na tvou současnou i na novou adresu. E-mail se změní, až potvrdíš obě.",
    changeEmailSent:
      "Poslali jsme dvě potvrzení — jedno na {current}, druhé na {next}. Otevři obě.",
    changeEmailSame: "Tuhle adresu už používáš.",
    changeEmailFailed: "Změnu e-mailu se nepodařilo spustit. Zkus to prosím znovu.",

    changePasswordLink: "Změnit heslo",
    changeEmailLink: "Změnit e-mail",
    deleteAccount: "Smazat účet",
    deleteAccountHint: "Napiš nám a tvoje data smažeme.",
    deleteAccountConfirm: "Smazat účet? Tvoje jméno, e-mail, telefon a fotky budou odstraněny a natrvalo se odhlásíš. Budoucí rezervace se zruší a nevyčerpané Kredity propadnou. Nelze to vrátit zpět.",
    deleteAccountFailed: "Účet se nepodařilo smazat. Napiš nám prosím e-mail.",
    deleteSubject: "Žádost o smazání účtu",
    badgePaid: "Zaplaceno",
    badgeReserved: "Čeká na platbu",
    badgeCash: "Hotově na place",
    badgeSeed: "Zdarma",
    badgeCancelled: "Zrušeno",
    badgeExpired: "Propadlo",
    past: "Odehrané",
    upcoming: "Nadcházející",
    cancelSuccess: "Rezervace zrušená. Kredity jsou zpátky.",
  },

  errors: {
    generic: "Něco se pokazilo. Zkus to prosím znovu.",
    partyTooLarge: "Tolik hostů se na jednu rezervaci nevejde.",
    // Round 16 item 19 — DRAFT.
    reasonRequired: "Napiš důvod — přečtou si ho všichni přihlášení hráči.",
    passNotConfigured: "Tahle permanentka zatím není v prodeji.",
    amountOutOfRange: "Tuhle částku teď nejde zaplatit. Dej prosím vědět organizátorovi.",
    capacityFull: "Tohle místo ti někdo vyfoukl, než ses rozhodl.",
    capacityFullTitle: "Místo je pryč",
    duplicateActiveBooking: "V tomhle zápase už místo máš.",
    duplicateActiveBookingTitle: "Rezervaci už máš",
    creditNegativeBlocked: "Na tuhle rezervaci nemáš dost kreditu.",
    insufficientPermission: "Na tohle nemáš oprávnění.",
    cancelWindowClosed: "Na zrušení téhle rezervace už je pozdě.",
    notSignedIn: "Nejdřív se přihlas.",
    gameNotWaitlistable: "Tenhle zápas frontu nepřijímá.",
    capacityFullWaitlist: "Místo dostal někdo jiný. Ve frontě na další zůstáváš.",
    gameNotBookable: "Tenhle zápas není otevřený k rezervaci.",
    gameAlreadyStarted: "Tenhle zápas už začal.",
    tryAgain: "Zkusit znovu",
  },

  purchase: {
    creditsOne: "{n} Kredit",
    creditsFew: "{n} Kredity",
    creditsMany: "{n} Kreditů",
    creditSummary: "Kupuješ: {credits} (1 Kredit = 1 místo na jednom Zápase). Cena celkem: {amount}. Platnost Kreditů: {days} dní od připsání, tj. do {date}; nevyčerpané Kredity poté propadají. Kredity lze použít jen na Rezervace Zápasů Playllu, nejsou převoditelné a nelze je vyměnit za peníze. Kredity ti připíšeme okamžitě po zaplacení. Od nákupu Kreditů nelze odstoupit. {terms}",
    termsLinkLabel: "Obchodní podmínky",
    reservationSummary: "Rezervuješ místo na Zápase {when}, {venue}. Úhrada: {credits}. Zrušení: Rezervaci můžeš zrušit nejpozději {hours} hodin před začátkem Zápasu, Kredit se ti vrátí. Při pozdějším zrušení nebo neúčasti Kredit propadá. Když Zápas zrušíme my, vrátíme ti Kredit a prodloužíme jeho platnost o {extensionDays} dní. Od Rezervace nelze odstoupit, protože jde o službu volného času poskytovanou v určitý den a čas (§ 1837 písm. j) občanského zákoníku).",
    reservationTitle: "Tvoje rezervace",
    lockedHint: "Zaškrtni políčko nahoře a platba se odemkne.",
  },

  pass: {
    title: "Herní permanentka",
    creditUnit: "1 Kredit = 1 místo na jednom Zápase, ať trvá jakkoli dlouho.",
    lede: "Předplať si zápasy se slevou. Přistanou ti kredity a samy se použijí na další rezervaci.",
    // The product name stays English in every locale — see lib/strings.ts.
    panelTitle: "Game Pass",
    panelBody: "Předplať si zápasy se slevou",
    creditsOne: "{n} kredit",
    creditsFew: "{n} kredity",
    creditsMany: "{n} kreditů",
    creditEqualsGame: "1 kredit = 1 zápas",

    // Round 15, item 2 — DRAFT. `{credits}` je celá fráze včetně tvaru
    // podstatného jména ("1 kredit" / "3 kredity" / "12 kreditů"), takže věta
    // kolem něj se nesmí snažit shodovat s číslem.
    creditsAddedTitle: "Kredity byly přidány",
    creditsAddedCount: "Teď máš {credits}.",
    creditsAddedBack: "Zpět na zápasy",
    tierPerGame: "{amount} za zápas",
    tierSaving: "Ušetříš {amount}",
    tierExpiresDays: "Platí {days} dní od připsání platby",
    tierNeverExpires: "Bez expirace",
    tierBuy: "Koupit permanentku",
    tierPurchase: "Koupit",
    tierMostPopular: "Nejoblíbenější",

    equivalence: "≈ {count} zápasů",
    howItWorks: "Jak to funguje",
    howItWorksBody:
      "Zaplatíš kartou, přes Apple Pay nebo Google Pay. Jakmile je platba potvrzená, kredity se ti automaticky připíšou na účet.",
    batchesTitle: "Tvůj kredit",
    batchesExpiring: "Zbývá {credits} · vyprší {date}",
    batchesNever: "{credits} · bez expirace",
    paymentsSoon: "Platby brzy spustíme.",
    tryThePass: "Nebo zkus Game Pass →",
    batchesNone: "Žádný kredit s expirací.",
  },

  toast: {
    bookingCreated: "Jsi v sestavě. Místo ti držíme.",
    signedIn: "Přihlášeno.",
    bookingCancelled: "Zrušeno — hodnota se ti vrátila jako kredity.",
    topupConfirmed: "Dobití potvrzeno. Zůstatek je aktualizovaný.",
    linkCopied: "Odkaz zkopírován.",
    failed: "Neprošlo to. Zkus to znovu.",
  },

  notifications: {
    // Round 16 item 13 — DRAFT.
    clearAll: "Smazat vše",
    deleteOne: "Smazat toto oznámení",
    // DRAFT — flagged for the standing native-review batch.
    bellLabel: "Oznámení",
    title: "Oznámení",
    empty: "Zatím nic.",
    kinds: {
      no_show_warning: {
        title: "Byl jsi označen jako neúčast",
        body:
          "Měl jsi místo a nedorazil jsi, takže ho nikdo z čekací listiny nedostal. " +
          "Příště zruš rezervaci předem — místo se jim hned vrátí.",
      },
      no_show_cleared: {
        title: "Neúčast byla zrušena",
        body: "Organizátor opravil soupisku. Nic se ti nepočítá.",
      },
    },
  },

  reviews: {
    eyebrow: "Jaký byl zápas?",
    ratingLegend: "Tvoje hodnocení, 1 až {max}",
    star: "{n} z {max}",
    tapToRate: "Klikni na hvězdu a ohodnoť ho",
    commentLabel: "Chceš něco dodat? (nepovinné)",
    commentPlaceholder: "Co bylo dobré, co by šlo líp…",
    send: "Odeslat",
    close: "Zavřít",
    thanks: "Díky! Pomůže nám to dělat lepší zápasy.",
    sendFailed: "Nepodařilo se odeslat. Zkontroluj připojení a zkus to znovu.",
  },
  common: {
    back: "Zpět",
    close: "Zavřít",
    dismiss: "Zavřít oznámení",
    loading: "Načítání…",
    // `czk` is NOT translated. `formatCzk()` renders "200 CZK" in every
    // language on purpose — see the header note.
  },

  /**
   * Oliver's Czech, delivered 2026-08-01, marked by him as a draft for a native
   * pass. Shipped as given: the English is the source, this is the translation,
   * and a session rewriting either would be inventing copy.
   */
  faq: {
    title: "Otázky",
    items: [
      {
        q: "Co si mám vzít s sebou?",
        a: "Stačí kopačky nebo botasky a chuť hrát. Rozlišováky, míče a rukavice zajišťujeme my. Brankáři se střídají, takže si nikdo nemusí vozit vlastní rukavice.",
      },
      {
        q: "Co když je zápas plný?",
        a: "Přidej se na čekací listinu. Jakmile se místo uvolní, dostanou e-mail všichni na listině a místo získá ten, kdo si ho zabere první.",
      },
      {
        q: "Jak zaplatím?",
        a: "Zaplať bezpečně kartou, přes Apple Pay nebo Google Pay při rezervaci, nebo použij kredity z permanentky.",
      },
      {
        q: "Musím umět dobře hrát?",
        a: "Vůbec ne. Vítáme všechny úrovně. Zápasy jsou přátelské, pokud odznak úrovně neříká jinak.",
      },
    ],
  },

  /**
   * E-maily (round 41) — informal "ty", like the rest of the Czech site.
   * `Variabilní symbol` and `QR platba` are the bank's own words in every
   * language; Credits are never written in crowns.
   */
  emails: {
    common: {
      when: "Kdy",
      where: "Kde",
      players: "Hráči",
      paid: "Zaplaceno",
      returned: "Vráceno",
      toPay: "K úhradě",
      variableSymbol: "Variabilní symbol",
      openMaps: "Otevřít v Mapách",
      seeLineup: "Zobrazit sestavu",
      findGame: "Najít zápas",
      findAnother: "Najít jiný zápas",
      calendarNote: "Přidej si ho do kalendáře — pozvánka je v příloze.",
      you: "Ty",
      placesOne: "{n} místo",
      placesFew: "{n} místa",
      placesMany: "{n} míst",
      guestsOne: "{n} host",
      guestsFew: "{n} hosté",
      guestsMany: "{n} hostů",
      cancelRule:
        "Nemůžeš přijít? Zruš rezervaci nejpozději **{hours} hodin před výkopem** a Kredit se ti vrátí. Později klikni na „{cantMakeIt}“, ať může hrát někdo z čekací listiny.",
      noWithdrawal:
        "Od Rezervace nelze odstoupit, protože jde o službu volného času poskytovanou v určitý den a čas (§ 1837 písm. j) občanského zákoníku).",
      rulesLink: "Pravidla komunity a hry",
      questions: "Dotazy a reklamace: {email}",
      termsAttached: "Obchodní podmínky platné ke dni objednávky najdeš v příloze (PDF).",
      footerBooked: "Tento e-mail ti přišel, protože sis rezervoval(a) Zápas.",
    },
    receipt: {
      title: "Doklad",
      order: "Objednávka",
      validUntil: "Platnost do",
      usedForGame: "použit na tento Zápas",
      paidBy: "Způsob platby",
      card: "kartou přes Stripe",
      bankTransfer: "bankovním převodem",
      termsNote: "Před platbou jsi potvrdil(a): „{wording}“ Zaškrtnuto {time}.",
    },
    bookingConfirmed: {
      subject: "Jsi v sestavě · {when} · {venue}",
      preheader: "Zruš nejpozději {hours} hodin před výkopem a Kredit se ti vrátí.",
      eyebrow: "Rezervace potvrzena",
      headline: "Jsi v sestavě.",
      lede: "{when}, {venue}. Uvidíme se na hřišti.",
    },
    guestsAdded: {
      subject: "Hosté přidáni · {when} · {venue}",
      preheader: "{places} · {venue}, {when}.",
      eyebrow: "Hosté přidáni",
      headline: "Jsou v sestavě.",
      lede: "{when}, {venue}: tvoji hosté jsou v sestavě.",
    },
    spotHeld: {
      subject: "Zaplať a místo je tvoje · {when}",
      preheader: "{amount}, variabilní symbol {vs}.",
      eyebrow: "Čeká na platbu",
      headline: "Místo je zamluvené.",
      lede: "Zaplať {amount} a zůstane tvoje — QR kód najdeš u zápasu, nebo použij údaje níže.",
      spdLabel: "QR platba (SPD)",
      cta: "Otevřít QR kód",
    },
    nudge: {
      subject: "Zaplať, jinak místo dostane jiný · {when}",
      preheader: "Další hráči čekají. Zaplať do {hours} hodin.",
      eyebrow: "Čeká na platbu",
      headline: "Na tvoje místo se čeká.",
      lede:
        "Zápas je plný a na čekací listině jsou další hráči. Zaplať do {hours} hodin, jinak místo dostane další v pořadí.",
      cta: "Zaplatit",
    },
    expiry: {
      subject: "Nezaplacené místo bylo uvolněno · {when}",
      preheader: "Nebylo zaplaceno včas, a tak přešlo na čekací listinu.",
      eyebrow: "Místo uvolněno",
      headline: "Místo propadlo.",
      lede:
        "{when}, {venue}: rezervace nebyla zaplacena včas, takže místo dostal někdo z čekací listiny.",
    },
    waitlistSpotOpen: {
      subject: "Uvolnilo se místo · {when}",
      preheader: "Kdo si ho zabere první, hraje.",
      eyebrow: "Čekací listina",
      headline: "Uvolnilo se místo.",
      lede:
        "{when}, {venue}: uvolnilo se místo. Všichni z čekací listiny se to dozvěděli současně — kdo si ho zabere první, hraje.",
      cta: "Zabrat místo",
      footer: "Tento e-mail ti přišel, protože jsi na čekací listině tohoto Zápasu.",
    },
    cancellationCredit: {
      subject: "Rezervace zrušena · {when}",
      preheaderCredit: "Vráceno na účet: {credits}.",
      preheaderNone: "Tvoje místo je uvolněné.",
      eyebrow: "Rezervace zrušena",
      headline: "Rezervace zrušena.",
      ledeCredit: "{when}, {venue}: tvoje místo je uvolněné. Vráceno na účet: {credits}.",
      ledeLate:
        "{when}, {venue}: tvoje místo je uvolněné. Bylo to méně než {hours} hodin před výkopem, takže se Kredit nevrací.",
      ledeUnpaid:
        "{when}, {venue}: tvoje místo je uvolněné. Nic nebylo zaplaceno, takže není co vracet.",
      footer: "Tento e-mail ti přišel, protože jsi zrušil(a) Rezervaci.",
    },
    gameCancelled: {
      subject: "Zápas zrušen · {when}",
      preheaderCredit: "Kredit je zpět, s platností o {extensionDays} dní delší.",
      preheaderNone: "Nic nebylo zaplaceno.",
      eyebrow: "Zápas zrušen",
      headline: "Zápas se nehraje.",
      lede: "{when}, {venue}: organizátor zápas zrušil.",
      creditLine: "Vráceno na účet: {credits}, s platností prodlouženou o {extensionDays} dní.",
      noCreditLine: "Nic nebylo zaplaceno, takže není co vracet.",
      footer: "Tento e-mail ti přišel, protože jsi měl(a) v tomto Zápase místo.",
    },
    creditsPurchased: {
      subject: "Doklad · {credits}",
      preheader: "Platnost do {date}. Použij je na jakýkoli Zápas.",
      eyebrow: "Platba přijata",
      headline: "Kredity připsány.",
      lede: "Připsáno na účet: {credits}, s platností do {date}.",
      ledeGameFull:
        "Zápas se zaplnil dřív, než jsi dokončil(a) platbu, takže z ní jsou Kredity: {credits}, s platností do {date}, na jakýkoli jiný Zápas.",
      balance: "Zůstatek",
      footer: "Tento e-mail ti přišel, protože sis koupil(a) Kredity.",
    },
    creditsExpiring: {
      subject: "Tvoje Kredity vyprší {date}",
      preheader: "Zbývá: {credits}. Zarezervuj si Zápas do té doby.",
      eyebrow: "Kredity brzy vyprší",
      headline: "Využij je, než propadnou.",
      lede:
        "Tvoje Kredity ({credits}) vyprší {date}. Zarezervuj si do té doby Zápas a nepropadnou.",
      left: "Zbývá",
      expires: "Platnost do",
      footer: "Tento e-mail ti přišel, protože máš na Hraj Fotbal Kredity.",
    },

    auth: {
      signInSubject: "Přihlášení do Hraj Fotbal",
      signInEyebrow: "Přihlášení",
      signInHeadline: "Tady je tvůj odkaz.",
      signInLede: "Kliknutím na tlačítko se přihlásíš.",
      signInCta: "Přihlásit se",
      confirmSubject: "Potvrď svůj e-mail",
      confirmEyebrow: "Skoro hotovo",
      confirmHeadline: "Potvrď svůj e-mail.",
      confirmLede: "Jedno kliknutí a tvůj účet Hraj Fotbal je připravený.",
      confirmCta: "Potvrdit e-mail",
      changeSubject: "Potvrď novou e-mailovou adresu",
      changeEyebrow: "Tvůj účet",
      changeHeadline: "Nová e-mailová adresa?",
      changeLede: "Požádal(a) jsi o změnu e-mailu u účtu Hraj Fotbal z {email} na {newEmail}. Tuto zprávu dostávají obě adresy a obě ji musí potvrdit.",
      changeCta: "Potvrdit změnu",
      code: "Tvůj kód",
      expiry: "Odkaz i kód platí jednu hodinu.",
      notYou: "Nežádal(a) jsi o to? Zprávu ignoruj — nic se nestane.",
      footer: "Tento e-mail ti přišel, protože tato adresa byla použita na Hraj Fotbal.",
    },
  },
};
