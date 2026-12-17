/* قريب — مفاتيح الدول (ISO | الاسم | المفتاح). الدول العربية أول القائمة. */
'use strict';
const Countries = (() => {
  const RAW = `OM|عُمان|968;SA|السعودية|966;AE|الإمارات|971;KW|الكويت|965;QA|قطر|974;BH|البحرين|973;YE|اليمن|967;
EG|مصر|20;JO|الأردن|962;IQ|العراق|964;SY|سوريا|963;LB|لبنان|961;PS|فلسطين|970;SD|السودان|249;LY|ليبيا|218;
TN|تونس|216;DZ|الجزائر|213;MA|المغرب|212;MR|موريتانيا|222;SO|الصومال|252;DJ|جيبوتي|253;KM|جزر القمر|269;
AF|أفغانستان|93;AL|ألبانيا|355;DE|ألمانيا|49;AD|أندورا|376;AO|أنغولا|244;AI|أنغويلا|1264;AG|أنتيغوا وباربودا|1268;
AR|الأرجنتين|54;AM|أرمينيا|374;AW|أروبا|297;AU|أستراليا|61;AT|النمسا|43;AZ|أذربيجان|994;AX|جزر أولاند|358;
BS|الباهاما|1242;BD|بنغلاديش|880;BB|باربادوس|1246;BY|بيلاروسيا|375;BE|بلجيكا|32;BZ|بليز|501;BJ|بنين|229;
BM|برمودا|1441;BT|بوتان|975;BO|بوليفيا|591;BA|البوسنة والهرسك|387;BW|بوتسوانا|267;BR|البرازيل|55;BN|بروناي|673;
BG|بلغاريا|359;BF|بوركينا فاسو|226;BI|بوروندي|257;BQ|هولندا الكاريبية|599;KH|كمبوديا|855;CM|الكاميرون|237;
CA|كندا|1;CV|الرأس الأخضر|238;KY|جزر كايمان|1345;CF|أفريقيا الوسطى|236;TD|تشاد|235;CL|تشيلي|56;CN|الصين|86;
CO|كولومبيا|57;CG|الكونغو|242;CD|الكونغو الديمقراطية|243;CK|جزر كوك|682;CR|كوستاريكا|506;CI|ساحل العاج|225;
HR|كرواتيا|385;CU|كوبا|53;CW|كوراساو|599;CY|قبرص|357;CZ|التشيك|420;DK|الدنمارك|45;DM|دومينيكا|1767;
DO|الدومينيكان|1809;EC|الإكوادور|593;SV|السلفادور|503;GQ|غينيا الاستوائية|240;ER|إريتريا|291;EE|إستونيا|372;
SZ|إسواتيني|268;ET|إثيوبيا|251;FK|جزر فوكلاند|500;FO|جزر فارو|298;FJ|فيجي|679;FI|فنلندا|358;FR|فرنسا|33;
GF|غويانا الفرنسية|594;PF|بولينيزيا الفرنسية|689;GA|الغابون|241;GM|غامبيا|220;GE|جورجيا|995;GH|غانا|233;
GI|جبل طارق|350;GR|اليونان|30;GL|غرينلاند|299;GD|غرينادا|1473;GP|غوادلوب|590;GU|غوام|1671;GT|غواتيمالا|502;
GG|غيرنزي|44;GN|غينيا|224;GW|غينيا بيساو|245;GY|غيانا|592;HT|هايتي|509;HN|هندوراس|504;HK|هونغ كونغ|852;
HU|المجر|36;IS|آيسلندا|354;IN|الهند|91;ID|إندونيسيا|62;IR|إيران|98;IE|أيرلندا|353;IM|جزيرة مان|44;IT|إيطاليا|39;
JM|جامايكا|1876;JP|اليابان|81;JE|جيرسي|44;KZ|كازاخستان|7;KE|كينيا|254;KI|كيريباتي|686;XK|كوسوفو|383;
KG|قيرغيزستان|996;LA|لاوس|856;LV|لاتفيا|371;LS|ليسوتو|266;LR|ليبيريا|231;LI|ليختنشتاين|423;LT|ليتوانيا|370;
LU|لوكسمبورغ|352;MO|ماكاو|853;MG|مدغشقر|261;MW|مالاوي|265;MY|ماليزيا|60;MV|جزر المالديف|960;ML|مالي|223;
MT|مالطا|356;MH|جزر مارشال|692;MQ|مارتينيك|596;MU|موريشيوس|230;YT|مايوت|262;MX|المكسيك|52;FM|ميكرونيزيا|691;
MD|مولدوفا|373;MC|موناكو|377;MN|منغوليا|976;ME|الجبل الأسود|382;MS|مونتسرات|1664;MZ|موزمبيق|258;MM|ميانمار|95;
NA|ناميبيا|264;NR|ناورو|674;NP|نيبال|977;NL|هولندا|31;NC|كاليدونيا الجديدة|687;NZ|نيوزيلندا|64;NI|نيكاراغوا|505;
NE|النيجر|227;NG|نيجيريا|234;NU|نيوي|683;KP|كوريا الشمالية|850;MK|مقدونيا الشمالية|389;MP|جزر ماريانا الشمالية|1670;
NO|النرويج|47;PK|باكستان|92;PW|بالاو|680;PA|بنما|507;PG|بابوا غينيا الجديدة|675;PY|باراغواي|595;PE|بيرو|51;
PH|الفلبين|63;PL|بولندا|48;PT|البرتغال|351;PR|بورتوريكو|1787;RE|لا ريونيون|262;RO|رومانيا|40;RU|روسيا|7;
RW|رواندا|250;SH|سانت هيلينا|290;KN|سانت كيتس ونيفيس|1869;LC|سانت لوسيا|1758;PM|سان بيير وميكلون|508;
VC|سانت فنسنت والغرينادين|1784;WS|ساموا|685;AS|ساموا الأمريكية|1684;SM|سان مارينو|378;ST|ساو تومي وبرينسيب|239;
SN|السنغال|221;RS|صربيا|381;SC|سيشل|248;SL|سيراليون|232;SG|سنغافورة|65;SX|سينت مارتن|1721;SK|سلوفاكيا|421;
SI|سلوفينيا|386;SB|جزر سليمان|677;ZA|جنوب أفريقيا|27;KR|كوريا الجنوبية|82;SS|جنوب السودان|211;ES|إسبانيا|34;
LK|سريلانكا|94;SR|سورينام|597;SE|السويد|46;CH|سويسرا|41;TW|تايوان|886;TJ|طاجيكستان|992;TZ|تنزانيا|255;
TH|تايلاند|66;TL|تيمور الشرقية|670;TG|توغو|228;TK|توكيلاو|690;TO|تونغا|676;TT|ترينيداد وتوباغو|1868;TR|تركيا|90;
TM|تركمانستان|993;TC|جزر تركس وكايكوس|1649;TV|توفالو|688;UG|أوغندا|256;UA|أوكرانيا|380;GB|المملكة المتحدة|44;
US|الولايات المتحدة|1;UY|الأوروغواي|598;UZ|أوزبكستان|998;VU|فانواتو|678;VA|الفاتيكان|379;VE|فنزويلا|58;
VN|فيتنام|84;VG|جزر العذراء البريطانية|1284;VI|جزر العذراء الأمريكية|1340;WF|واليس وفوتونا|681;ZM|زامبيا|260;
ZW|زيمبابوي|263;IO|إقليم المحيط الهندي البريطاني|246`;

  const list = RAW.split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const [iso, name, code] = s.split('|');
    return { iso, name, code, flag: flag(iso) };
  });
  const byIso = Object.fromEntries(list.map(c => [c.iso, c]));
  // للبحث عن الدولة من الرقم الكامل: المفاتيح الأطول أول (1868 قبل 1)
  const byCode = [...list].sort((a, b) => b.code.length - a.code.length);
  const MAIN = { '1': 'US', '7': 'RU', '44': 'GB', '262': 'RE', '358': 'FI', '599': 'CW' };

  function flag(iso) { return String.fromCodePoint(...[...iso.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)); }

  /** الدولة الافتراضية: من لغة الجهاز أو المنطقة الزمنية، وإلا عُمان */
  function guess() {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
    const TZ = { Muscat: 'OM', Riyadh: 'SA', Dubai: 'AE', Kuwait: 'KW', Qatar: 'QA', Bahrain: 'BH', Aden: 'YE', Cairo: 'EG',
      Amman: 'JO', Baghdad: 'IQ', Damascus: 'SY', Beirut: 'LB', Gaza: 'PS', Hebron: 'PS', Khartoum: 'SD', Tripoli: 'LY',
      Tunis: 'TN', Algiers: 'DZ', Casablanca: 'MA', Nouakchott: 'MR', Mogadishu: 'SO', Djibouti: 'DJ', Karachi: 'PK',
      Kolkata: 'IN', Calcutta: 'IN', Dhaka: 'BD', Manila: 'PH', Istanbul: 'TR', London: 'GB' };
    const city = tz.split('/').pop();
    if (TZ[city]) return TZ[city];
    const langs = navigator.languages || [navigator.language || ''];
    for (const l of langs) { const m = /[-_]([A-Z]{2})$/i.exec(l); if (m && byIso[m[1].toUpperCase()]) return m[1].toUpperCase(); }
    return 'OM';
  }

  /** يحوّل (الدولة + الرقم المحلي) لرقم دولي بالأرقام فقط، مثل 96891234567 */
  function full(iso, national) {
    const c = byIso[iso]; if (!c) return '';
    let n = String(national || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
    if (n.startsWith('00')) n = n.slice(2);
    if (n.startsWith(c.code) && n.length - c.code.length >= 6) n = n.slice(c.code.length);   // كتب المفتاح مرة ثانية
    if (iso !== 'IT') n = n.replace(/^0+/, '');                                              // صفر البداية المحلي
    return c.code + n;
  }
  function valid(iso, national) {
    const f = full(iso, national), c = byIso[iso];
    if (!c) return false;
    const n = f.length - c.code.length;
    return n >= 5 && n <= 14 && f.length >= 8 && f.length <= 15;
  }
  /** الدولة من الرقم الكامل */
  function of(num) {
    num = String(num || '');
    const hits = byCode.filter(c => num.startsWith(c.code));
    if (!hits.length) return null;
    const best = hits[0].code.length;
    const same = hits.filter(c => c.code.length === best);
    return same.find(c => c.iso === MAIN[c.code]) || same[0];
  }
  /** شكل جميل: +968 9123 4567 */
  function pretty(num) {
    const c = of(num); if (!c) return '+' + num;
    const n = String(num).slice(c.code.length);
    return '+' + c.code + ' ' + n.replace(/(\d{3,4})(?=\d{3,4}$)/, '$1 ');
  }
  return { list, byIso, flag, guess, full, valid, of, pretty };
})();
