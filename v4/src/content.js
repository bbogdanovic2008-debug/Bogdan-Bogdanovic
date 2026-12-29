// Podaci sa www.fkvojvodina.rs, stanje 28. 12. 2026. Bez logike.
const SITE = 'https://www.fkvojvodina.rs/';

export const FIXTURES = [
  { date: '2027-02-06', home: 'Železničar', away: 'Vojvodina' },
  { date: '2027-02-13', home: 'Vojvodina', away: 'Čukarički' },
  { date: '2027-02-20', home: 'Zemun', away: 'Vojvodina' },
  { date: '2027-02-27', home: 'Vojvodina', away: 'Partizan' },
  { date: '2027-03-06', home: 'IMT', away: 'Vojvodina' },
  { date: '2027-03-13', home: 'Vojvodina', away: 'Radnički Niš' },
  { date: '2027-03-20', home: 'Radnički 1923', away: 'Vojvodina' },
  { date: '2027-03-27', home: 'Vojvodina', away: 'Mladost' },
];

export const RESULTS = [
  { date: '2026-12-06', home: 'Vojvodina', away: 'Novi Pazar', score: [2, 3] },
  { date: '2026-11-28', home: 'Radnik Surdulica', away: 'Vojvodina', score: [1, 2] },
  { date: '2026-11-22', home: 'Mačva', away: 'Vojvodina', score: [1, 5] },
  { date: '2026-11-08', home: 'Vojvodina', away: 'Crvena zvezda', score: [0, 1] },
  { date: '2026-11-01', home: 'OFK Beograd', away: 'Vojvodina', score: [0, 2] },
  { date: '2026-10-28', home: 'Sloven', away: 'Vojvodina', score: [1, 0], comp: 'Kup Srbije' },
];

export const TABLE = [
  ['Crvena zvezda', 52], ['Vojvodina', 38], ['Železničar', 38], ['IMT', 29], ['Čukarički', 28],
  ['Radnički 1923', 26], ['Radnik Surdulica', 26], ['Novi Pazar', 25], ['Partizan', 20], ['Mladost', 18],
  ['Mačva', 13], ['OFK Beograd', 11], ['Radnički Niš', 11], ['Zemun', 10],
];

const SR = 'Srbija';
export const SQUAD = [
  { id: 'golmani', name: 'Golmani', players: [
    [1, 'Matija', 'Gočmanac', SR], [12, 'Dragan', 'Rosić', SR], [71, 'Bogdan', 'Bogdanović', SR]] },
  { id: 'odbrana', name: 'Odbrana', players: [
    [2, 'Kufre', 'Eta', 'Kamerun'], [5, 'Đorđe', 'Crnomarković', SR], [6, 'Siniša', 'Tanjga', SR],
    [13, 'Vladan', 'Novevski', 'Srbija / Severna Makedonija'], [15, 'Erhan', 'Mašović', SR], [16, 'Mihai', 'Butean', 'Rumunija'],
    [22, 'Lazar', 'Nikolić', SR], [23, 'Lukas', 'Baros', 'Brazil'], [26, 'Kornel', 'Suč', 'Mađarska'], [66, 'Mateja', 'Gašić', SR]] },
  { id: 'vezni', name: 'Vezni red', players: [
    [4, 'Marko', 'Poletanović', SR], [7, 'Stefan', 'Mitrović', SR], [8, 'Marko', 'Veličković', SR],
    [10, 'Dejan', 'Zukić', SR], [18, 'Njegoš', 'Petrović', SR], [20, 'Dragan', 'Kokanović', SR],
    [27, 'Petar', 'Sukačev', SR], [35, 'Ifet', 'Đakovac', 'Bosna i Hercegovina'], [77, 'Lazar', 'Ranđelović', SR]] },
  { id: 'napad', name: 'Napad', players: [
    [9, 'Aleksa', 'Vukanović', SR], [19, 'Stefan', 'Stanisavljević', SR], [21, 'Milan', 'Kolarević', SR],
    [33, 'Vuk', 'Boškan', SR], [99, 'Nardin', 'Mulahusejnović', 'Bosna i Hercegovina']] },
];

export const SCORERS = [
  ['Dejan Zukić', 9], ['Nardin Mulahusejnović', 8], ['Milan Kolarević', 5],
  ['Petar Sukačev', 4], ['Lazar Ranđelović', 4], ['Ifet Đakovac', 3],
];

// has: delovi koji postoje te godine; now: deo o kome je reč
export const TIMELINE = [
  { year: 1924, title: 'Otvaranje na Vidovdan', has: ['west'], now: ['west'], big: true,
    text: 'Stadion je otvoren 28. juna, na mestu starog biciklističkog velodroma. Projekat je napravio predsednik kluba, inženjer David Popović Daka, a gradnju su zajedno poneli Vojvodina i FK Juda Makabi. Te godine obeležavalo se 120 godina od Prvog srpskog ustanka, pa je dobio ime po njegovom vođi.' },
  { year: 1931, title: 'Prvi krov', has: ['west', 'roof'], now: ['roof'],
    text: 'Zapadna tribina, tada jedina, proširena je i natkrivena. Primala je oko 500 gledalaca. Ostale strane terena su ograđene.' },
  { year: 1967, title: 'Takačeve oči', has: ['west', 'roof', 'lights2'], now: ['lights2'], big: true, figure: ['35.000', 'gledalaca protiv Seltika, najviše u istoriji stadiona'],
    text: 'Silvester Takač prešao je u Ren, a od tog novca podignuta su dva reflektora. Navijači su ih prozvali Takačeve oči. Prvi put su upaljena 1. marta, u četvrtfinalu Kupa evropskih šampiona protiv Seltika. Vojvodina je pobedila 1:0.' },
  { year: 1979, title: 'Oluja ruši krov', has: ['west', 'broken', 'lights2'], now: ['broken'],
    text: 'Vetar je 16. februara dostizao 170 km na sat i srušio krov zapadne tribine. Ljudskih žrtava nije bilo, a krov je podignut ponovo.' },
  { year: 1991, title: 'Severna tribina', has: ['west', 'roof', 'lights2', 'north'], now: ['north'],
    text: 'Završena je izgradnja severne tribine, visoke krivine iza gola.' },
  { year: 2004, title: 'Nova staza, bez svetla', has: ['west', 'roof', 'north', 'track'], now: ['track'],
    text: 'Oko terena je postavljena tartan staza. Kapacitet je smanjen, a stari reflektori su uklonjeni.' },
  { year: 2007, title: 'Ponovo Karađorđe', has: ['west', 'roof', 'north', 'track'], now: ['name'],
    text: 'Posle Drugog svetskog rata stadion se zvao Gradski. Odlukom grada od 2. aprila vraćeno mu je prvo ime. Iste godine sever je dobio stolice.' },
  { year: 2009, title: 'Semafor u boji', has: ['west', 'roof', 'north', 'track', 'board'], now: ['board'],
    text: 'Za Evropsko prvenstvo za juniore u atletici postavljen je semafor od 41 kvadratnog metra, prvi u boji na nekom stadionu u Srbiji.' },
  { year: 2011, title: 'Svetlo posle sedam godina', has: ['west', 'roof', 'north', 'track', 'board', 'lights4'], now: ['lights4'],
    text: 'Podignuta su četiri nova reflektora, jačine 1.700 luksa.' },
  { year: 2013, title: 'Južna tribina', has: ['west', 'roof', 'north', 'track', 'board', 'lights4', 'south'], now: ['south'],
    text: 'Srušena je stara kuća koja je delila južnu tribinu. Tribina je potpuno renovirana, a ispod nje su svlačionice, pres sala, ambulanta i soba za doping kontrolu.' },
  { year: 2024, title: 'Sto godina', has: ['west', 'roof', 'north', 'track', 'board', 'lights4', 'south', 'turf'], now: ['turf'], big: true,
    text: 'U godini jubileja, od 24. juna do prve nedelje septembra, postavljen je novi teren sa hibridnom travom, grejanjem, drenažom i sistemom za navodnjavanje.' },
];

export const STANDS = [
  { id: 'west', name: 'Zapad', cap: '4.302', text: 'Jedina natkrivena tribina. Tu su svečana loža sa 149 mesta, galerije „66“ i „89“ sa 67 i 88 mesta i novinarska loža za 48 predstavnika medija.' },
  { id: 'east', name: 'Istok', cap: '2.772', text: 'Niska tribina duž prave strane terena, preko puta zapadne. Karte su ovde najpovoljnije: 500 dinara za kategoriju II i 300 za kategoriju III.' },
  { id: 'north', name: 'Sever', cap: '3.994', text: 'Visoka krivina iza gola. Završena je 1991, a stolice je dobila 2007. godine. U cenovniku za sezonu 2026/27 nema karata za ovu tribinu.' },
  { id: 'south', name: 'Jug', cap: '3.480', text: 'Krivina iz odvojenih blokova, renovirana 2013. Ispod nje su svlačionice i pres sala. Na utakmicama je samo za gostujuće navijače.' },
];

export const HONOURS = [
  { year: 1966, kind: 'title', name: 'Prvak Jugoslavije', text: 'Prva titula, sa osam bodova više od drugog Dinama. Trener je bio Branko Stanković, tehnički direktor Vujadin Boškov.' },
  { year: 1989, kind: 'title', name: 'Prvak Jugoslavije', text: 'Druga titula, u godini 75. rođendana kluba. Vojvodina je prvo mesto držala praktično od početka sezone do kraja.' },
  { year: 1977, kind: 'cup', name: 'Srednjoevropski kup', text: 'Ispred Sparte iz Praga, Fiorentine i Vašaša.' },
  { year: 2014, kind: 'cup', name: 'Kup Srbije', text: 'Finale u Beogradu: Jagodina, 2:0.' },
  { year: 2020, kind: 'cup', name: 'Kup Srbije', text: 'Finale u Nišu: Partizan, 4:2 posle penala.' },
  { year: 1967, kind: 'run', name: 'Četvrtfinale Kupa evropskih šampiona', text: 'Vojvodina je izbacila Admiru i Atletiko Madrid, a u Novom Sadu je pobedila Seltik 1:0. Dalje je posle revanša u Glazgovu prošao Seltik.' },
];

export const LEGENDS = ['Kosta Hadži', 'Jozef Velker', 'Vujadin Boškov', 'Todor Veselinović', 'Radomir Krstić',
  'Branko Stanković', 'Ilija Pantelić', 'Silvester Takač', 'Petar Nikezić', 'Miloš Šestić'];

export const facts = [
  { big: '1914', text: 'Svetloplave dresove za prvu utakmicu Vojvodine sašila je majka igrača Milorada Milićeva.' },
  { big: '26', text: 'Toliko godina imao je Kosta Hadži kada je 1924. postao prvi trener u istoriji kluba.' },
  { big: '1933', text: 'Prva večernja utakmica u Novom Sadu igrana je pod velikim sijalicama okačenim o bandere.' },
  { big: '1991', text: 'Te godine Vujadin Boškov je kao trener osvojio titulu prvaka Italije sa Sampdorijom.' },
  { big: '74.', text: 'U tom minutu gol Atletiku iz Madrida dao je Vojvodinin golman, Ilija Pantelić.' },
  { big: '6:1', text: 'Tim rezultatom Srbija je na Karađorđu 2012. pobedila Vels u kvalifikacijama za Svetsko prvenstvo.' },
];

export const NEWS = [
  { date: '2026-12-28', title: 'Voša startovala pripreme pred nastavak sezone',
    url: SITE + 'vosa-startovala-pripreme-pred-nastavak-sezone/?script=lat' },
  { date: '2026-12-28', title: 'Dragoljub Zbiljić ugostio Milana Simića: Jača saradnja Vojvodine i Železničara iz Inđije',
    url: SITE + 'dragoljub-zbiljic-ugostio-milana-simica-jaca-saradanja-vojvodine-i-zeleznicara-iz-indjije/?script=lat' },
  { date: '2026-12-25', title: 'Ispisana istorija, održani treninzi i seminar na Kosovu i Metohiji',
    url: SITE + 'ispisana-istorija-odrzani-treninzi-i-seminar-na-kosovu-i-metohiji/?script=lat' },
];

export const CATEGORIES = [
  { num: 'I', clubs: 'Crvena zvezda, Partizan i sve UEFA utakmice' },
  { num: 'II', clubs: 'Radnički 1923, Čukarički, Novi Pazar, OFK Beograd, Radnički Niš, Železničar' },
  { num: 'III', clubs: 'Svi ostali klubovi' },
];

export const BUSES = ['1', '3', '7', '11b', '64', '68', '69', '70', '71', '72', '73', '74', '76', '77', '78', '79', '84'];

export const LINKS = {
  site: SITE,
  shop: SITE + 'prodavnica/',
  news: SITE + 'vesti/',
  map: 'https://www.google.com/maps/search/?api=1&query=Stadion+Kara%C4%91or%C4%91e+Novi+Sad',
  social: [
    ['Instagram', 'https://www.instagram.com/fk_vojvodina/?hl=sr'],
    ['Facebook', 'https://sr-rs.facebook.com/FudbalskiKlubVojvodina/'],
    ['YouTube', 'https://www.youtube.com/channel/UC3I_0TDeUilfz0iM2h6E0Mg'],
    ['TikTok', 'https://www.tiktok.com/@fk.vojvodina'],
  ],
};
