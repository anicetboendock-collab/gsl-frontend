"""
Decoupage administratif de la RDC (KYU section 5, Localisation) — A VALIDER.

Point ouvert §14 de la specification : le referentiel officiel (provinces,
villes, territoires, communes, secteurs, chefferies) et sa mise a jour ne sont
pas encore fixes. Ce jeu initial, etabli a partir de la loi de programmation
de 2015 (26 provinces) et des 145 territoires, est marque `to_validate` :
- les 26 provinces, avec leurs villes et leurs territoires ;
- les 24 communes de Kinshasa ;
- les communes des principales villes de province, a completer ;
- aucun secteur ni chefferie (plus de 700 entites) : tant qu'une ville ou un
  territoire n'a pas de subdivision, le demandeur saisit la commune, le secteur
  ou la chefferie en texte libre (champ `communeText`).
L'administrateur complete et corrige le referentiel par l'API sans redeploiement.
"""

KINSHASA_COMMUNES = [
    "Bandalungwa", "Barumbu", "Bumbu", "Gombe", "Kalamu", "Kasa-Vubu", "Kimbanseke", "Kinshasa", "Kintambo", "Kisenso",
    "Lemba", "Limete", "Lingwala", "Makala", "Maluku", "Masina", "Matete", "Mont-Ngafula", "Ndjili", "Ngaba", "Ngaliema",
    "Ngiri-Ngiri", "Nsele", "Selembao",
]  # fmt: skip

# Communes des villes de province (liste partielle, a completer).
CITY_COMMUNES = {
    "Matadi": ["Matadi", "Mvuzi", "Nzanza"],
    "Boma": ["Kabondo", "Kalamu", "Nzadi"],
    "Kikwit": ["Kazamba", "Lukemi", "Lukolela", "Nzinda"],
    "Mbandaka": ["Mbandaka", "Wangata"],
    "Kisangani": ["Kabondo", "Kisangani", "Lubunga", "Makiso", "Mangobo", "Tshopo"],
    "Bunia": ["Mbunya", "Nyakasanza", "Shari"],
    "Goma": ["Goma", "Karisimbi"],
    "Beni": ["Beni", "Bungulu", "Mulekera", "Ruwenzori"],
    "Butembo": ["Bulengera", "Kimemi", "Mususa", "Vulamba"],
    "Bukavu": ["Bagira", "Ibanda", "Kadutu"],
    "Uvira": ["Kalundu", "Kavimvira", "Mulongwe"],
    "Kindu": ["Alunguli", "Kasuku", "Mikelenge"],
    "Lubumbashi": ["Annexe", "Kamalondo", "Kampemba", "Katuba", "Kenya", "Lubumbashi", "Rwashi"],
    "Likasi": ["Kikula", "Likasi", "Panda", "Shituru"],
    "Kolwezi": ["Dilala", "Manika"],
    "Mbuji-Mayi": ["Bipemba", "Dibindi", "Diulu", "Kanshi", "Muya"],
    "Kananga": ["Kananga", "Katoka", "Lukonga", "Ndesha", "Nganza"],
    "Tshikapa": ["Dibumba I", "Dibumba II", "Kanzala", "Mabondo", "Mbumba"],
}

# Province -> (villes, territoires)
PROVINCES = {
    "Kinshasa": (["Kinshasa"], []),
    "Kongo-Central": (
        ["Matadi", "Boma"],
        ["Kasangulu", "Kimvula", "Luozi", "Lukula", "Madimba", "Mbanza-Ngungu", "Moanda", "Seke-Banza", "Songololo", "Tshela"],
    ),
    "Kwango": (["Kenge"], ["Feshi", "Kahemba", "Kasongo-Lunda", "Kenge", "Popokabaka"]),
    "Kwilu": (["Bandundu", "Kikwit"], ["Bagata", "Bulungu", "Gungu", "Idiofa", "Masi-Manimba"]),
    "Mai-Ndombe": (["Inongo"], ["Bolobo", "Inongo", "Kiri", "Kutu", "Kwamouth", "Mushie", "Oshwe", "Yumbi"]),
    "Équateur": (["Mbandaka"], ["Basankusu", "Bikoro", "Bolomba", "Bomongo", "Ingende", "Lukolela", "Makanza"]),
    "Sud-Ubangi": (["Gemena", "Zongo"], ["Budjala", "Gemena", "Kungu", "Libenge"]),
    "Nord-Ubangi": (["Gbadolite"], ["Bosobolo", "Businga", "Mobayi-Mbongo", "Yakoma"]),
    "Mongala": (["Lisala"], ["Bongandanga", "Bumba", "Lisala"]),
    "Tshuapa": (["Boende"], ["Befale", "Boende", "Bokungu", "Djolu", "Ikela", "Monkoto"]),
    "Tshopo": (["Kisangani"], ["Bafwasende", "Banalia", "Basoko", "Isangi", "Opala", "Ubundu", "Yahuma"]),
    "Bas-Uele": (["Buta"], ["Aketi", "Ango", "Bambesa", "Bondo", "Buta", "Poko"]),
    "Haut-Uele": (["Isiro"], ["Dungu", "Faradje", "Niangara", "Rungu", "Wamba", "Watsa"]),
    "Ituri": (["Bunia"], ["Aru", "Djugu", "Irumu", "Mahagi", "Mambasa"]),
    "Nord-Kivu": (["Goma", "Beni", "Butembo"], ["Beni", "Lubero", "Masisi", "Nyiragongo", "Rutshuru", "Walikale"]),
    "Sud-Kivu": (["Bukavu", "Uvira"], ["Fizi", "Idjwi", "Kabare", "Kalehe", "Mwenga", "Shabunda", "Uvira", "Walungu"]),
    "Maniema": (["Kindu"], ["Kabambare", "Kailo", "Kasongo", "Kibombo", "Lubutu", "Pangi", "Punia"]),
    "Haut-Katanga": (["Lubumbashi", "Likasi"], ["Kambove", "Kasenga", "Kipushi", "Mitwaba", "Pweto", "Sakania"]),
    "Lualaba": (["Kolwezi"], ["Dilolo", "Kapanga", "Lubudi", "Mutshatsha", "Sandoa"]),
    "Haut-Lomami": (["Kamina"], ["Bukama", "Kabongo", "Kamina", "Kaniama", "Malemba-Nkulu"]),
    "Tanganyika": (["Kalemie"], ["Kabalo", "Kalemie", "Kongolo", "Manono", "Moba", "Nyunzu"]),
    "Lomami": (["Kabinda", "Mwene-Ditu"], ["Kabinda", "Kamiji", "Lubao", "Luilu", "Ngandajika"]),
    "Kasaï-Oriental": (["Mbuji-Mayi"], ["Kabeya-Kamwanga", "Katanda", "Lupatapata", "Miabi", "Tshilenge"]),
    "Sankuru": (["Lusambo"], ["Katako-Kombe", "Kole", "Lodja", "Lomela", "Lubefu", "Lusambo"]),
    "Kasaï-Central": (["Kananga"], ["Demba", "Dibaya", "Dimbelenge", "Kazumba", "Luiza"]),
    "Kasaï": (["Tshikapa"], ["Dekese", "Ilebo", "Kamonia", "Luebo", "Mweka"]),
}
