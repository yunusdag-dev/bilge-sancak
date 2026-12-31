// Oyun bölgelerinin tanımı: her bölge, Natural Earth il/eyaletlerinin birleşimidir.
// Seçici: 'XXX' = ülkenin tamamı · ['XXX', 'ad1,ad2'] = o ülkeden bu il/bölgeler.
// ESP, FRA, ITA ve GBR için adlar üst bölge (region) alanıyla eşleşir.

const r = (id, realm, tr, en, ...pick) => ({ id, realm, tr, en, pick });

export const REGION_DEFS = [
  // Britanya Adaları
  r('england', 'britain', 'İngiltere', 'England', ['GBR', 'North West,West Midlands,South West,North East,Yorkshire and the Humber,East Midlands,East,South East,Greater London']),
  r('scotland', 'britain', 'İskoçya', 'Scotland', ['GBR', 'Eastern,North Eastern,South Western,Highlands and Islands']),
  r('wales', 'britain', 'Galler', 'Wales', ['GBR', 'West Wales and the Valleys,East Wales']),
  r('ireland', 'britain', 'İrlanda', 'Ireland', 'IRL', ['GBR', 'Northern Ireland']),
  // İberya
  r('portugal', 'iberia', 'Portekiz', 'Portugal', ['PRT', '!Azores,Madeira']),
  r('castile', 'iberia', 'Kastilya', 'Castile', ['ESP', 'Castilla y León,Castilla-La Mancha,Madrid,Galicia,Asturias,Cantabria,La Rioja,País Vasco']),
  r('andalusia', 'iberia', 'Endülüs', 'Andalusia', ['ESP', 'Andalucía,Extremadura,Murcia,Ceuta,Melilla']),
  r('aragon', 'iberia', 'Aragon', 'Aragon', ['ESP', 'Aragón,Cataluña,Valenciana,Islas Baleares,Foral de Navarra']),
  // Frank Diyarı
  r('paris', 'france', 'Paris', 'Paris', ['FRA', 'Île-de-France,Hauts-de-France,Normandie,Grand Est,Centre-Val de Loire']),
  r('aquitaine', 'france', 'Akitanya', 'Aquitaine', ['FRA', 'Bretagne,Pays de la Loire,Nouvelle-Aquitaine']),
  r('provence', 'france', 'Provans', 'Provence', ['FRA', "Occitanie,Provence-Alpes-Côte-d'Azur,Auvergne-Rhône-Alpes,Corse,Bourgogne-Franche-Comté"]),
  // Cermen Diyarı
  r('benelux', 'germany', 'Alçak Ülkeler', 'Low Countries', 'BEL', 'NLD', 'LUX'),
  r('saxony', 'germany', 'Saksonya', 'Saxony', ['DEU', 'Niedersachsen,Schleswig-Holstein,Hamburg,Bremen,Mecklenburg-Vorpommern,Brandenburg,Berlin,Sachsen,Sachsen-Anhalt,Thüringen']),
  r('rhineland', 'germany', 'Ren Eyaletleri', 'Rhineland', ['DEU', 'Nordrhein-Westfalen,Hessen,Rheinland-Pfalz,Saarland']),
  r('bavaria', 'germany', 'Bavyera', 'Bavaria', ['DEU', 'Bayern,Baden-Württemberg']),
  r('switzerland', 'germany', 'Alpler', 'The Alps', 'CHE'),
  r('austria', 'germany', 'Avusturya', 'Austria', 'AUT'),
  r('bohemia', 'germany', 'Bohemya', 'Bohemia', 'CZE'),
  // İtalya
  r('lombardy', 'italy', 'Lombardiya & Venedik', 'Lombardy & Venice', ['ITA', "Valle d'Aosta,Piemonte,Lombardia,Trentino-Alto Adige,Liguria,Emilia-Romagna,Veneto,Friuli-Venezia Giulia"]),
  r('rome', 'italy', 'Roma', 'Rome', ['ITA', 'Lazio,Toscana,Umbria,Marche,Abruzzo,Sardegna']),
  r('naples', 'italy', 'Napoli & Sicilya', 'Naples & Sicily', ['ITA', 'Campania,Apulia,Basilicata,Calabria,Molise,Sicily']),
  // Kuzey
  r('denmark', 'scandinavia', 'Danimarka', 'Denmark', 'DNK'),
  r('norway', 'scandinavia', 'Norveç', 'Norway', ['NOR', '!Svalbard,Bouvet Island']),
  r('sweden', 'scandinavia', 'İsveç', 'Sweden', 'SWE'),
  r('finland', 'scandinavia', 'Finlandiya', 'Finland', 'FIN', 'ALD'),
  // Lehistan
  r('poland', 'lehistan', 'Lehistan', 'Poland', 'POL'),
  r('baltics', 'lehistan', 'Baltık', 'Baltics', 'LTU', 'LVA', 'EST', ['RUS', 'Kaliningrad']),
  r('belarus', 'lehistan', 'Belarus', 'Belarus', 'BLR'),
  // Karadeniz'in kuzeyi
  r('kiev', 'steppe', 'Kiev', 'Kyiv', ['UKR', 'Chernihiv,Volyn,Rivne,Zhytomyr,Kiev,Kiev City,Transcarpathia,Chernivtsi,Ivano-Frankivs\'k,Vinnytsya,L\'viv,Sumy,Khmel\'nyts\'kyy,Ternopil\',Cherkasy,Poltava,Kirovohrad']),
  r('donbass', 'steppe', 'Doğu Bozkırı', 'Eastern Steppe', ['UKR', "Kharkiv,Luhans'k,Donets'k,Dnipropetrovs'k,Zaporizhzhya"]),
  r('crimea', 'steppe', 'Kırım & Özi', 'Crimea & Ochakov', ['RUS', 'Crimea,Sevastopol'], ['UKR', 'Crimea,Sevastopol,Odessa,Mykolayiv,Kherson']),
  // Rus Diyarı
  r('moscow', 'rus', 'Moskova', 'Moscow', ['RUS', "Moskovskaya,Moskva,Tver',Yaroslavl',Vladimir,Ivanovo,Kostroma,Ryazan',Tula,Kaluga,Smolensk,Bryansk,Orel"]),
  r('petersburg', 'rus', 'Novgorod', 'Novgorod', ['RUS', 'City of St. Petersburg,Leningrad,Novgorod,Pskov,Karelia']),
  r('arkhangelsk', 'rus', 'Kuzey Rusya', 'Northern Russia', ['RUS', "Arkhangel'sk,Murmansk,Vologda,Komi,Nenets"]),
  r('kazan', 'rus', 'Kazan', 'Kazan', ['RUS', "Tatarstan,Nizhegorod,Chuvash,Mariy-El,Mordovia,Ul'yanovsk,Penza,Samara,Saratov"]),
  r('ural', 'rus', 'Ural', 'Ural', ['RUS', "Perm',Sverdlovsk,Chelyabinsk,Bashkortostan,Kirov,Udmurt,Orenburg,Kurgan"]),
  r('don', 'rus', 'Don Boyu', 'Don Lands', ['RUS', 'Kursk,Belgorod,Voronezh,Lipetsk,Tambov,Rostov,Volgograd']),
  r('astrakhan', 'rus', 'Astrahan', 'Astrakhan', ['RUS', "Astrakhan',Kalmyk"]),
  // Rumeli
  r('hungary', 'rumelia', 'Macaristan', 'Hungary', 'HUN', 'SVK'),
  r('bosnia', 'rumelia', 'Bosna & Dalmaçya', 'Bosnia & Dalmatia', 'BIH', 'HRV', 'SVN'),
  r('serbia', 'rumelia', 'Sırbistan', 'Serbia', 'SRB', 'KOS', 'MNE'),
  r('albania', 'rumelia', 'Arnavutluk & Üsküp', 'Albania & Skopje', 'ALB', 'MKD'),
  r('wallachia', 'rumelia', 'Eflak-Boğdan', 'Wallachia', 'ROU', 'MDA'),
  r('bulgaria', 'rumelia', 'Bulgaristan', 'Bulgaria', 'BGR'),
  r('greece', 'rumelia', 'Selanik', 'Salonica', ['GRC', 'Dytiki Makedonia,Ipeiros,Kentriki Makedonia,Anatoliki Makedonia kai Thraki,Thessalia,Ayion Oros']),
  r('morea', 'rumelia', 'Mora & Girit', 'Morea & Crete', ['GRC', 'Stereá Elláda,Attiki,Peloponnisos,Dytiki Ellada,Kriti,Notio Aigaio,Voreio Aigaio,Ionioi Nisoi']),
  // Anadolu: Osmanlı vilayetleri. Sancaklar bugünkü il sınırlarına en yakın hâliyle; dokunulamayacak kadar küçük kalanlar
  // bağlı oldukları vilayete katıldı (Edirne ve İzmit > İstanbul, Biga > Hüdavendigâr, Bitlis > Van, Kars > Erzurum). Maraş, 1866'ya kadarki eyaletiyle.
  r('istanbul', 'anatolia', 'İstanbul & Edirne', 'Istanbul & Edirne', ['TUR', 'Istanbul,Kocaeli,Yalova,Sakarya,Edirne,Kirklareli,Tekirdag']),
  r('bursa', 'anatolia', 'Hüdavendigâr', 'Hüdavendigâr', ['TUR', 'Bursa,Balikesir,Çanakkale,Bilecik,Kütahya,Eskisehir,Afyonkarahisar,Usak']),
  r('aydin', 'anatolia', 'Aydın', 'Aydın', ['TUR', 'Izmir,Aydin,Manisa,Mugla,Denizli']),
  r('konya', 'anatolia', 'Konya', 'Konya', ['TUR', 'Konya,Karaman,Isparta,Burdur,Antalya,Nigde,Aksaray,Nevsehir']),
  r('ankara', 'anatolia', 'Ankara', 'Ankara', ['TUR', 'Ankara,Kinkkale,Kirsehir,Kayseri,Yozgat,Çorum']),
  r('kastamonu', 'anatolia', 'Kastamonu', 'Kastamonu', ['TUR', 'Kastamonu,Sinop,Çankiri,Bolu,Düzce,Zinguldak,Bartın,Karabük']),
  r('sivas', 'anatolia', 'Sivas', 'Sivas', ['TUR', 'Sivas,Tokat,Amasya']),
  r('trabzon', 'anatolia', 'Trabzon', 'Trabzon', ['TUR', 'Trabzon,Rize,Artvin,Giresun,Ordu,Samsun,Gümüshane']),
  r('adana', 'anatolia', 'Adana', 'Adana', ['TUR', 'Adana,Mersin,Osmaniye']),
  r('maras', 'anatolia', 'Maraş', 'Maraş', ['TUR', 'K. Maras,Gaziantep,Kilis,Hatay']),
  r('harput', 'anatolia', 'Harput', 'Harput', ['TUR', 'Elazig,Malatya,Tunceli,Adiyaman']),
  r('erzurum', 'anatolia', 'Erzurum', 'Erzurum', ['TUR', 'Erzurum,Erzincan,Bayburt,Kars,Ardahan,Iğdir,Agri,Bingöl']),
  r('van', 'anatolia', 'Van', 'Van', ['TUR', 'Van,Hakkari,Bitlis,Mus']),
  r('diyarbakir', 'anatolia', 'Diyarbekir', 'Diyarbekir', ['TUR', 'Diyarbakir,Mardin,Sanliurfa,Batman,Siirt,Sirnak']),
  r('cyprus', 'anatolia', 'Kıbrıs', 'Cyprus', 'CYP', 'CYN'),
  // Kafkasya
  r('circassia', 'caucasus', 'Çerkesya & Dağıstan', 'Circassia & Dagestan', ['RUS', "Krasnodar,Adygey,Karachay-Cherkess,Kabardin-Balkar,North Ossetia,Ingush,Chechnya,Dagestan,Stavropol'"]),
  r('georgia', 'caucasus', 'Gürcistan', 'Georgia', 'GEO'),
  r('azerbaijan', 'caucasus', 'Azerbaycan', 'Azerbaijan', 'AZE', 'ARM'),
  // Şam
  r('syria', 'sham', 'Şam & Halep', 'Damascus & Aleppo', 'SYR'),
  r('jerusalem', 'sham', 'Kudüs', 'Jerusalem', 'ISR', 'PSX', 'LBN'),
  r('jordan', 'sham', 'Ürdün', 'Transjordan', 'JOR'),
  // Irak
  r('mosul', 'iraq', 'Musul', 'Mosul', ['IRQ', "Dihok,Arbil,As-Sulaymaniyah,Ninawa,At-Ta'mim,Sala ad-Din"]),
  r('baghdad', 'iraq', 'Bağdat', 'Baghdad', ['IRQ', "Al-Anbar,Baghdad,Babil,Diyala,Karbala',An-Najaf,Al-Qādisiyyah"]),
  r('basra', 'iraq', 'Basra', 'Basra', ['IRQ', 'Al-Basrah,Al-Muthannia,Wasit,Maysan,Dhi-Qar'], 'KWT'),
  // Arabistan
  r('hejaz', 'arabia', 'Hicaz', 'Hejaz', ['SAU', 'Tabuk,Al Madinah,Makkah,Al Bahah']),
  r('najd', 'arabia', 'Necid', 'Najd', ['SAU', "Ar Riyad,Al Quassim,Ha'il,Al Jawf,Al Hudud ash Shamaliyah"]),
  r('hasa', 'arabia', 'Lahsa', 'Al-Hasa', ['SAU', 'Ash Sharqiyah'], 'QAT', 'BHR'),
  r('yemen', 'arabia', 'Yemen', 'Yemen', 'YEM', ['SAU', 'Najran,`Asir,Jizan']),
  r('oman', 'arabia', 'Umman', 'Oman', 'OMN', 'ARE'),
  // Nil
  r('cairo', 'nile', 'Kahire', 'Cairo', ['EGY', "Shamal Sina',Janub Sina',Matruh,As Suways,Bur Sa`id,Ad Daqahliyah,Ash Sharqiyah,Al Isma`iliyah,Dumyat,Kafr ash Shaykh,Al Buhayrah,Al Iskandariyah,Al Qahirah,Al Jizah,Al Minufiyah,Al Qalyubiyah,Al Gharbiyah,Al Fayyum"]),
  r('said', 'nile', 'Yukarı Mısır', 'Upper Egypt', ['EGY', 'Aswan,Al Bahr al Ahmar,Al Wadi at Jadid,Al Minya,Bani Suwayf,Suhaj,Qina,Asyut,Luxor']),
  r('sudan', 'nile', 'Sudan', 'Sudan', ['SDN', 'Northern,River Nile,Red Sea,Kassala,Gedarif,Khartoum,Gezira,Sennar,White Nile,North Kordufan,North Darfur']),
  r('habesh', 'nile', 'Habeş', 'Abyssinia', 'ERI', 'DJI', ['ETH', 'Tigray,Afar,Amhara']),
  // Mağrip
  r('cyrenaica', 'maghreb', 'Berka', 'Cyrenaica', ['LBY', 'Al Butnan,Al Qubbah,Al Jabal al Akhdar,Al Marj,Benghazi,Ajdabiya,Al Kufrah']),
  r('tripoli', 'maghreb', 'Trablusgarp', 'Tripoli', ['LBY', "Ghadamis,An Nuqat al Khams,Murzuq,Ash Shati',Ghat,Surt,Misratah,Al Marqab,Tajura' wa an Nawahi al Arba,Az Zawiyah,Al Jifarah,Mizdah,Al Jufrah,Sabha,Wadi al Hayaa"]),
  r('tunis', 'maghreb', 'Tunus', 'Tunis', 'TUN'),
  r('algiers', 'maghreb', 'Cezayir', 'Algiers', ['DZA', '!Adrar,Tamanghasset,Tindouf,Illizi,Béchar']),
  r('morocco', 'maghreb', 'Fas', 'Morocco', 'MAR'),
  // Acem
  r('tabriz', 'persia', 'Tebriz', 'Tabriz', ['IRN', 'West Azarbaijan,East Azarbaijan,Ardebil,Zanjan,Gilan,Kordestan,Kermanshah,Hamadan']),
  r('isfahan', 'persia', 'İsfahan', 'Isfahan', ['IRN', 'Tehran,Alborz,Qazvin,Qom,Markazi,Esfahan,Mazandaran,Semnan,Golestan,Yazd,Lorestan,Ilam,Chahar Mahall and Bakhtiari']),
  r('shiraz', 'persia', 'Şiraz', 'Shiraz', ['IRN', 'Fars,Khuzestan,Bushehr,Hormozgan,Kohgiluyeh and Buyer Ahmad,Kerman']),
  r('khorasan', 'persia', 'Horasan', 'Khorasan', ['IRN', 'North Khorasan,Razavi Khorasan,South Khorasan,Sistan and Baluchestan']),
];

/**
 * Deniz geçişleri: kara sınırı olmayan ama saldırılabilen komşuluklar. Yalnızca dar boğazlar ve adaların tek yolu;
 * uzun açık deniz yolu (ör. Roma-Cezayir) oyuncuya "bölge atlandı" gibi göründüğü için yoktur. Kalanlar haritada kesik çizgiyle çizilir.
 */
export const SEA_LINKS = [
  ['england', 'paris'], ['england', 'benelux'], ['england', 'ireland'], ['scotland', 'ireland'],
  ['denmark', 'norway'], ['denmark', 'sweden'], ['finland', 'baltics'], ['sweden', 'finland'],
  ['andalusia', 'morocco'], ['naples', 'albania'], ['naples', 'morea'],
  ['morea', 'aydin'], ['cyprus', 'adana'], ['cyprus', 'jerusalem'],
  ['crimea', 'circassia'], ['hejaz', 'said'], ['yemen', 'habesh'],
  ['oman', 'shiraz'], ['jordan', 'hejaz'], ['wales', 'ireland'], ['lombardy', 'bosnia'],
];
