(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./route-time"));
  else root.BudaoZonePicker = factory(root.BudaoRouteTime);
}(typeof window !== "undefined" ? window : null, function (clock) {
  "use strict";
  // Public domain IANA tzdb 2026c zone.tab, columns 1 and 3. Also supplies
  // the menu on WebViews without Intl.supportedValuesOf.
  const regions = `
AD Europe/Andorra
AE Asia/Dubai
AF Asia/Kabul
AG America/Antigua
AI America/Anguilla
AL Europe/Tirane
AM Asia/Yerevan
AO Africa/Luanda
AQ Antarctica/McMurdo
AQ Antarctica/Casey
AQ Antarctica/Davis
AQ Antarctica/DumontDUrville
AQ Antarctica/Mawson
AQ Antarctica/Palmer
AQ Antarctica/Rothera
AQ Antarctica/Syowa
AQ Antarctica/Troll
AQ Antarctica/Vostok
AR America/Argentina/Buenos_Aires
AR America/Argentina/Cordoba
AR America/Argentina/Salta
AR America/Argentina/Jujuy
AR America/Argentina/Tucuman
AR America/Argentina/Catamarca
AR America/Argentina/La_Rioja
AR America/Argentina/San_Juan
AR America/Argentina/Mendoza
AR America/Argentina/San_Luis
AR America/Argentina/Rio_Gallegos
AR America/Argentina/Ushuaia
AS Pacific/Pago_Pago
AT Europe/Vienna
AU Australia/Lord_Howe
AU Antarctica/Macquarie
AU Australia/Hobart
AU Australia/Melbourne
AU Australia/Sydney
AU Australia/Broken_Hill
AU Australia/Brisbane
AU Australia/Lindeman
AU Australia/Adelaide
AU Australia/Darwin
AU Australia/Perth
AU Australia/Eucla
AW America/Aruba
AX Europe/Mariehamn
AZ Asia/Baku
BA Europe/Sarajevo
BB America/Barbados
BD Asia/Dhaka
BE Europe/Brussels
BF Africa/Ouagadougou
BG Europe/Sofia
BH Asia/Bahrain
BI Africa/Bujumbura
BJ Africa/Porto-Novo
BL America/St_Barthelemy
BM Atlantic/Bermuda
BN Asia/Brunei
BO America/La_Paz
BQ America/Kralendijk
BR America/Noronha
BR America/Belem
BR America/Fortaleza
BR America/Recife
BR America/Araguaina
BR America/Maceio
BR America/Bahia
BR America/Sao_Paulo
BR America/Campo_Grande
BR America/Cuiaba
BR America/Santarem
BR America/Porto_Velho
BR America/Boa_Vista
BR America/Manaus
BR America/Eirunepe
BR America/Rio_Branco
BS America/Nassau
BT Asia/Thimphu
BW Africa/Gaborone
BY Europe/Minsk
BZ America/Belize
CA America/St_Johns
CA America/Halifax
CA America/Glace_Bay
CA America/Moncton
CA America/Goose_Bay
CA America/Blanc-Sablon
CA America/Toronto
CA America/Iqaluit
CA America/Atikokan
CA America/Winnipeg
CA America/Resolute
CA America/Rankin_Inlet
CA America/Regina
CA America/Swift_Current
CA America/Edmonton
CA America/Cambridge_Bay
CA America/Inuvik
CA America/Vancouver
CA America/Creston
CA America/Dawson_Creek
CA America/Fort_Nelson
CA America/Whitehorse
CA America/Dawson
CC Indian/Cocos
CD Africa/Kinshasa
CD Africa/Lubumbashi
CF Africa/Bangui
CG Africa/Brazzaville
CH Europe/Zurich
CI Africa/Abidjan
CK Pacific/Rarotonga
CL America/Santiago
CL America/Coyhaique
CL America/Punta_Arenas
CL Pacific/Easter
CM Africa/Douala
CN Asia/Shanghai
CN Asia/Urumqi
CO America/Bogota
CR America/Costa_Rica
CU America/Havana
CV Atlantic/Cape_Verde
CW America/Curacao
CX Indian/Christmas
CY Asia/Nicosia
CY Asia/Famagusta
CZ Europe/Prague
DE Europe/Berlin
DE Europe/Busingen
DJ Africa/Djibouti
DK Europe/Copenhagen
DM America/Dominica
DO America/Santo_Domingo
DZ Africa/Algiers
EC America/Guayaquil
EC Pacific/Galapagos
EE Europe/Tallinn
EG Africa/Cairo
EH Africa/El_Aaiun
ER Africa/Asmara
ES Europe/Madrid
ES Africa/Ceuta
ES Atlantic/Canary
ET Africa/Addis_Ababa
FI Europe/Helsinki
FJ Pacific/Fiji
FK Atlantic/Stanley
FM Pacific/Chuuk
FM Pacific/Pohnpei
FM Pacific/Kosrae
FO Atlantic/Faroe
FR Europe/Paris
GA Africa/Libreville
GB Europe/London
GD America/Grenada
GE Asia/Tbilisi
GF America/Cayenne
GG Europe/Guernsey
GH Africa/Accra
GI Europe/Gibraltar
GL America/Nuuk
GL America/Danmarkshavn
GL America/Scoresbysund
GL America/Thule
GM Africa/Banjul
GN Africa/Conakry
GP America/Guadeloupe
GQ Africa/Malabo
GR Europe/Athens
GS Atlantic/South_Georgia
GT America/Guatemala
GU Pacific/Guam
GW Africa/Bissau
GY America/Guyana
HK Asia/Hong_Kong
HN America/Tegucigalpa
HR Europe/Zagreb
HT America/Port-au-Prince
HU Europe/Budapest
ID Asia/Jakarta
ID Asia/Pontianak
ID Asia/Makassar
ID Asia/Jayapura
IE Europe/Dublin
IL Asia/Jerusalem
IM Europe/Isle_of_Man
IN Asia/Kolkata
IO Indian/Chagos
IQ Asia/Baghdad
IR Asia/Tehran
IS Atlantic/Reykjavik
IT Europe/Rome
JE Europe/Jersey
JM America/Jamaica
JO Asia/Amman
JP Asia/Tokyo
KE Africa/Nairobi
KG Asia/Bishkek
KH Asia/Phnom_Penh
KI Pacific/Tarawa
KI Pacific/Kanton
KI Pacific/Kiritimati
KM Indian/Comoro
KN America/St_Kitts
KP Asia/Pyongyang
KR Asia/Seoul
KW Asia/Kuwait
KY America/Cayman
KZ Asia/Almaty
KZ Asia/Qyzylorda
KZ Asia/Qostanay
KZ Asia/Aqtobe
KZ Asia/Aqtau
KZ Asia/Atyrau
KZ Asia/Oral
LA Asia/Vientiane
LB Asia/Beirut
LC America/St_Lucia
LI Europe/Vaduz
LK Asia/Colombo
LR Africa/Monrovia
LS Africa/Maseru
LT Europe/Vilnius
LU Europe/Luxembourg
LV Europe/Riga
LY Africa/Tripoli
MA Africa/Casablanca
MC Europe/Monaco
MD Europe/Chisinau
ME Europe/Podgorica
MF America/Marigot
MG Indian/Antananarivo
MH Pacific/Majuro
MH Pacific/Kwajalein
MK Europe/Skopje
ML Africa/Bamako
MM Asia/Yangon
MN Asia/Ulaanbaatar
MN Asia/Hovd
MO Asia/Macau
MP Pacific/Saipan
MQ America/Martinique
MR Africa/Nouakchott
MS America/Montserrat
MT Europe/Malta
MU Indian/Mauritius
MV Indian/Maldives
MW Africa/Blantyre
MX America/Mexico_City
MX America/Cancun
MX America/Merida
MX America/Monterrey
MX America/Matamoros
MX America/Chihuahua
MX America/Ciudad_Juarez
MX America/Ojinaga
MX America/Mazatlan
MX America/Bahia_Banderas
MX America/Hermosillo
MX America/Tijuana
MY Asia/Kuala_Lumpur
MY Asia/Kuching
MZ Africa/Maputo
NA Africa/Windhoek
NC Pacific/Noumea
NE Africa/Niamey
NF Pacific/Norfolk
NG Africa/Lagos
NI America/Managua
NL Europe/Amsterdam
NO Europe/Oslo
NP Asia/Kathmandu
NR Pacific/Nauru
NU Pacific/Niue
NZ Pacific/Auckland
NZ Pacific/Chatham
OM Asia/Muscat
PA America/Panama
PE America/Lima
PF Pacific/Tahiti
PF Pacific/Marquesas
PF Pacific/Gambier
PG Pacific/Port_Moresby
PG Pacific/Bougainville
PH Asia/Manila
PK Asia/Karachi
PL Europe/Warsaw
PM America/Miquelon
PN Pacific/Pitcairn
PR America/Puerto_Rico
PS Asia/Gaza
PS Asia/Hebron
PT Europe/Lisbon
PT Atlantic/Madeira
PT Atlantic/Azores
PW Pacific/Palau
PY America/Asuncion
QA Asia/Qatar
RE Indian/Reunion
RO Europe/Bucharest
RS Europe/Belgrade
RU Europe/Kaliningrad
RU Europe/Moscow
UA Europe/Simferopol
RU Europe/Kirov
RU Europe/Volgograd
RU Europe/Astrakhan
RU Europe/Saratov
RU Europe/Ulyanovsk
RU Europe/Samara
RU Asia/Yekaterinburg
RU Asia/Omsk
RU Asia/Novosibirsk
RU Asia/Barnaul
RU Asia/Tomsk
RU Asia/Novokuznetsk
RU Asia/Krasnoyarsk
RU Asia/Irkutsk
RU Asia/Chita
RU Asia/Yakutsk
RU Asia/Khandyga
RU Asia/Vladivostok
RU Asia/Ust-Nera
RU Asia/Magadan
RU Asia/Sakhalin
RU Asia/Srednekolymsk
RU Asia/Kamchatka
RU Asia/Anadyr
RW Africa/Kigali
SA Asia/Riyadh
SB Pacific/Guadalcanal
SC Indian/Mahe
SD Africa/Khartoum
SE Europe/Stockholm
SG Asia/Singapore
SH Atlantic/St_Helena
SI Europe/Ljubljana
SJ Arctic/Longyearbyen
SK Europe/Bratislava
SL Africa/Freetown
SM Europe/San_Marino
SN Africa/Dakar
SO Africa/Mogadishu
SR America/Paramaribo
SS Africa/Juba
ST Africa/Sao_Tome
SV America/El_Salvador
SX America/Lower_Princes
SY Asia/Damascus
SZ Africa/Mbabane
TC America/Grand_Turk
TD Africa/Ndjamena
TF Indian/Kerguelen
TG Africa/Lome
TH Asia/Bangkok
TJ Asia/Dushanbe
TK Pacific/Fakaofo
TL Asia/Dili
TM Asia/Ashgabat
TN Africa/Tunis
TO Pacific/Tongatapu
TR Europe/Istanbul
TT America/Port_of_Spain
TV Pacific/Funafuti
TW Asia/Taipei
TZ Africa/Dar_es_Salaam
UA Europe/Kyiv
UG Africa/Kampala
UM Pacific/Midway
UM Pacific/Wake
US America/New_York
US America/Detroit
US America/Kentucky/Louisville
US America/Kentucky/Monticello
US America/Indiana/Indianapolis
US America/Indiana/Vincennes
US America/Indiana/Winamac
US America/Indiana/Marengo
US America/Indiana/Petersburg
US America/Indiana/Vevay
US America/Chicago
US America/Indiana/Tell_City
US America/Indiana/Knox
US America/Menominee
US America/North_Dakota/Center
US America/North_Dakota/New_Salem
US America/North_Dakota/Beulah
US America/Denver
US America/Boise
US America/Phoenix
US America/Los_Angeles
US America/Anchorage
US America/Juneau
US America/Sitka
US America/Metlakatla
US America/Yakutat
US America/Nome
US America/Adak
US Pacific/Honolulu
UY America/Montevideo
UZ Asia/Samarkand
UZ Asia/Tashkent
VA Europe/Vatican
VC America/St_Vincent
VE America/Caracas
VG America/Tortola
VI America/St_Thomas
VN Asia/Ho_Chi_Minh
VU Pacific/Efate
WF Pacific/Wallis
WS Pacific/Apia
YE Asia/Aden
YT Indian/Mayotte
ZA Africa/Johannesburg
ZM Africa/Lusaka
ZW Africa/Harare
`.trim();
  const aliases = {
    "Asia/Bangkok": "泰国 · 普吉岛 / 曼谷 · Phuket",
    "Asia/Shanghai": "中国大陆 · 北京 / 上海 · Beijing / Shanghai",
    "Asia/Tokyo": "日本 · 东京 / 大阪 Osaka",
    "Asia/Seoul": "韩国 · 首尔", "Asia/Taipei": "台北", "Asia/Hong_Kong": "香港",
    "Asia/Macau": "澳门", "Asia/Kolkata": "印度 · 加尔各答 / 新德里 Delhi / Mumbai",
    "Asia/Kathmandu": "尼泊尔 · 加德满都", "Asia/Ho_Chi_Minh": "越南 · 胡志明市 / 河内 Hanoi",
    "Asia/Kuala_Lumpur": "马来西亚 · 吉隆坡", "Asia/Dubai": "迪拜", "Asia/Manila": "马尼拉",
    "Asia/Jakarta": "雅加达", "Asia/Makassar": "巴厘岛 Bali", "Asia/Jerusalem": "耶路撒冷",
    "America/Los_Angeles": "美国西海岸 · 洛杉矶 / 旧金山 San Francisco / 西雅图 Seattle",
    "America/New_York": "美国东海岸 · 纽约 / 波士顿 Boston", "America/Denver": "美国 · 丹佛",
    "America/Chicago": "美国 · 芝加哥", "America/Toronto": "多伦多", "America/Vancouver": "温哥华",
    "Europe/London": "伦敦", "Europe/Paris": "巴黎", "Europe/Berlin": "柏林",
    "Europe/Madrid": "马德里", "Europe/Rome": "罗马", "Europe/Moscow": "莫斯科",
    "Australia/Sydney": "澳大利亚 · 悉尼", "Australia/Melbourne": "墨尔本",
    "Australia/Perth": "珀斯", "Australia/Adelaide": "阿德莱德", "Australia/Brisbane": "布里斯班",
    "Pacific/Auckland": "新西兰 · 奥克兰", "Pacific/Honolulu": "美国 · 夏威夷 / 檀香山 Hawaii",
    "UTC": "协调世界时"
  };

  function catalog() {
    const zones = new Map();
    const names = typeof Intl.DisplayNames === "function" ?
      ["zh-CN", "en"].map(locale => new Intl.DisplayNames(locale, { type: "region" })) : [];
    const known = new Set(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []);
    function add(id, code) {
      if (!known.has(id) && !clock.valid(id)) return;
      const region = code ? names.map(n => n.of(code)) : [];
      const label = [aliases[id] || region[0], id].filter(Boolean).join(" · ");
      const key = known.has(id) ? id : new Intl.DateTimeFormat("en", {timeZone:id}).resolvedOptions().timeZone;
      const extra = id === "Asia/Bangkok" ? "清迈 Chiang Mai ภูเก็ต กรุงเทพฯ Pattaya 芭提雅" : "";
      if (!zones.has(key)) zones.set(key, { id, label, keywords: [label, key, code, extra, ...region].join(" ") });
    }
    for (const line of regions.split("\n")) {
      const [code, id] = line.split(" ");
      add(id, code);
    }
    for (const id of known) add(id);
    add("UTC");
    return Array.from(zones.values()).sort((a,b) => a.id.localeCompare(b.id));
  }

  function search(list, query) {
    const normalize = s => s.toLowerCase().replace(/[_/]+/g, " ");
    const words = normalize(query.trim()).split(/\s+/);
    return list.filter(item => words.every(word => normalize(item.keywords).includes(word)));
  }

  function mount(form, dateName, timeName) {
    const select = form.elements.timezone;
    const input = form.querySelector("[data-zone-search]");
    const hint = form.querySelector("[data-zone-hint]");
    const date = form.elements[dateName], time = form.elements[timeName];
    const list = catalog();
    const popular = new Map(Array.from(select.options, (option, index) => [option.value, index]));
    list.sort((a, b) => (popular.get(a.id) ?? Infinity) - (popular.get(b.id) ?? Infinity));
    const groups = {Africa:"非洲", America:"美洲", Antarctica:"南极洲", Arctic:"北极",
      Asia:"亚洲", Atlantic:"大西洋", Australia:"澳大利亚", Europe:"欧洲", Indian:"印度洋", Pacific:"太平洋"};
    let saved = select.value;
    function render(query) {
      const matches = query ? search(list, query) : list;
      select.replaceChildren();
      const sections = new Map();
      function add(title, text, id) {
        if (!sections.has(title)) {
          const group = document.createElement("optgroup");
          group.label = title;
          sections.set(title, group);
          select.appendChild(group);
        }
        sections.get(title).appendChild(new Option(text, id));
      }
      const common = item => popular.has(item.id) || item.id === "UTC";
      if (!query && !list.some(item => item.id === saved)) add("已保存", saved, saved);
      for (const item of matches.filter(common)) add("常用", item.label, item.id);
      for (const item of matches.filter(item => !common(item))) {
        const area = item.id.split("/")[0];
        add(groups[area] || area, item.label, item.id);
      }
      if (query) {
        select.insertBefore(new Option(matches.length ? "请选择匹配时区（" + matches.length + "）" : "无匹配，请更换关键词", ""), select.firstChild);
        select.value = "";
      } else select.value = saved;
      update();
    }
    function issue() {
      if (!select.value) return "请在搜索结果中选择时区，或清空搜索以保留原时区。";
      if (!clock.valid(select.value)) return "当前设备不支持该时区，请重新选择或更新浏览器。";
      const event = clock.resolve(date.value, time.value, select.value);
      if (date.value && time.value && event.error === "invalid_datetime") return "请检查日期和集合时间，例如 2026-12-26 和 06:30。";
      if (time.value && event.error === "nonexistent_local_time") return "该时区在这一天跳过了这个集合时间，请调整时间。";
      return "";
    }
    function update() {
      const event = clock.resolve(date.value, time.value, select.value);
      hint.textContent = issue() || (event.label && date.value && time.value ?
        "集合地当地时间 · " + event.label + (event.repeated ? "（时钟回拨，按第一次计算）" : "") :
        "请按集合地的当地日期和时间填写。");
    }
    function restore(id) {
      saved = id;
      input.value = "";
      render("");
    }
    input.addEventListener("input", () => render(input.value.trim()));
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (select.options.length === 2 && !select.value) {
        select.value = select.options[1].value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      } else select.focus();
    });
    select.addEventListener("change", () => {
      if (!select.value) return;
      saved = select.value;
      if (input.value) restore(saved);
      else update();
    });
    for (const field of [date, time]) field.addEventListener("input", update);
    render("");
    return { restore, issue, value: () => select.value || saved };
  }
  return { catalog, search, mount };
}));
