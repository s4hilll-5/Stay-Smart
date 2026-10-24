#!/usr/bin/env python3
"""Build the Stay-Smart India catalogue from an OpenStreetMap (Overpass) export.

Input : scripts/data/osm-india-stays.tsv  (from scripts/fetch-osm.mjs: tourism=hotel|motel|hostel|guest_house|apartment|chalet|alpine_hut, leisure=resort)
        scripts/data/in_cities.json       (GeoNames cities via the `all-the-cities` npm package)
Output: public/data/hotels-india.json     (compact rows, expanded at runtime by src/data/catalog.ts)

Run from the project root:  python scripts/build_catalog.py

Prices, ratings, review counts and (where OSM has no `stars` tag) star class are
deterministic *estimates* derived from the stay type, city tier and location.
"""
import csv, json, math, os, re, hashlib, unicodedata, collections, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(HERE, 'data')

STATES = {
    '01': 'Andaman & Nicobar', '02': 'Andhra Pradesh', '03': 'Assam', '05': 'Chandigarh',
    '06': 'Dadra & Nagar Haveli and Daman & Diu', '07': 'Delhi', '09': 'Gujarat', '10': 'Haryana',
    '11': 'Himachal Pradesh', '12': 'Jammu & Kashmir', '13': 'Kerala', '14': 'Lakshadweep',
    '16': 'Maharashtra', '17': 'Manipur', '18': 'Meghalaya', '19': 'Karnataka', '20': 'Nagaland',
    '21': 'Odisha', '22': 'Puducherry', '23': 'Punjab', '24': 'Rajasthan', '25': 'Tamil Nadu',
    '26': 'Tripura', '28': 'West Bengal', '29': 'Sikkim', '30': 'Arunachal Pradesh', '31': 'Mizoram',
    '32': 'Dadra & Nagar Haveli and Daman & Diu', '33': 'Goa', '34': 'Bihar', '35': 'Madhya Pradesh',
    '36': 'Uttar Pradesh', '37': 'Chhattisgarh', '38': 'Jharkhand', '39': 'Uttarakhand', '40': 'Telangana',
    '41': 'Ladakh',
}

RENAME = {
    'Cochin': 'Kochi', 'Mysore': 'Mysuru', 'Mangalore': 'Mangaluru', 'Gurgaon': 'Gurugram', 'Allahabad': 'Prayagraj',
    'Bhubaneshwar': 'Bhubaneswar', 'Dehra Dun': 'Dehradun', 'Dharamsala': 'Dharamshala', 'Lonavla': 'Lonavala',
    'Calcutta': 'Kolkata', 'Bombay': 'Mumbai', 'Madras': 'Chennai', 'Benares': 'Varanasi', 'Trivandrum': 'Thiruvananthapuram',
    'Surat': 'Surat', 'Vadodara': 'Vadodara', 'Baroda': 'Vadodara', 'Calicut': 'Kozhikode', 'Pondicherry': 'Puducherry',
    'Gauhati': 'Guwahati', 'Simla': 'Shimla', 'Ootacamund': 'Ooty', 'Mamallapuram': 'Mahabalipuram', 'Hubli': 'Hubballi',
    'Belgaum': 'Belagavi', 'Gulbarga': 'Kalaburagi', 'Bellary': 'Ballari', 'Shimoga': 'Shivamogga', 'Tumkur': 'Tumakuru',
    'Mormugao': 'Vasco da Gama', 'Teni': 'Theni', 'Tuticorin': 'Thoothukudi', 'Trichinopoly': 'Tiruchirappalli',
}

# Destinations that are missing or poorly named in GeoNames -> (name, state, lat, lng, radius_km)
DESTINATIONS = [
    ('Manali', 'Himachal Pradesh', 32.2432, 77.1892, 9), ('McLeod Ganj', 'Himachal Pradesh', 32.2426, 76.3213, 3.5),
    ('Dharamshala', 'Himachal Pradesh', 32.2190, 76.3234, 8), ('Kasol', 'Himachal Pradesh', 32.0100, 77.3150, 6),
    ('Shimla', 'Himachal Pradesh', 31.1048, 77.1734, 10), ('Kasauli', 'Himachal Pradesh', 30.8986, 76.9653, 5),
    ('Dalhousie', 'Himachal Pradesh', 32.5387, 75.9710, 7), ('Bir Billing', 'Himachal Pradesh', 32.0442, 76.7230, 6),
    ('Spiti (Kaza)', 'Himachal Pradesh', 32.2276, 78.0710, 15), ('Kufri', 'Himachal Pradesh', 31.0977, 77.2678, 3),
    ('Rishikesh', 'Uttarakhand', 30.0869, 78.2676, 10), ('Mussoorie', 'Uttarakhand', 30.4598, 78.0644, 7),
    ('Nainital', 'Uttarakhand', 29.3803, 79.4636, 7), ('Auli', 'Uttarakhand', 30.5280, 79.5660, 6),
    ('Lansdowne', 'Uttarakhand', 29.8377, 78.6871, 5), ('Mukteshwar', 'Uttarakhand', 29.4722, 79.6479, 5),
    ('Jim Corbett', 'Uttarakhand', 29.5300, 78.7747, 25), ('Almora', 'Uttarakhand', 29.5971, 79.6591, 6),
    ('Darjeeling', 'West Bengal', 27.0410, 88.2663, 7), ('Kalimpong', 'West Bengal', 27.0594, 88.4695, 6),
    ('Gangtok', 'Sikkim', 27.3389, 88.6065, 8), ('Pelling', 'Sikkim', 27.3000, 88.2400, 6),
    ('Leh', 'Ladakh', 34.1526, 77.5771, 10), ('Srinagar', 'Jammu & Kashmir', 34.0837, 74.7973, 12),
    ('Gulmarg', 'Jammu & Kashmir', 34.0484, 74.3805, 7), ('Pahalgam', 'Jammu & Kashmir', 34.0161, 75.3150, 7),
    ('Katra', 'Jammu & Kashmir', 32.9917, 74.9319, 6), ('Shillong', 'Meghalaya', 25.5788, 91.8933, 12),
    ('Cherrapunji', 'Meghalaya', 25.2702, 91.7323, 10), ('Tawang', 'Arunachal Pradesh', 27.5860, 91.8590, 12),
    ('Ooty', 'Tamil Nadu', 11.4102, 76.6950, 9), ('Coonoor', 'Tamil Nadu', 11.3530, 76.7959, 5),
    ('Kodaikanal', 'Tamil Nadu', 10.2381, 77.4892, 7), ('Yercaud', 'Tamil Nadu', 11.7753, 78.2093, 5),
    ('Mahabalipuram', 'Tamil Nadu', 12.6208, 80.1945, 6), ('Kanyakumari', 'Tamil Nadu', 8.0883, 77.5385, 6),
    ('Rameswaram', 'Tamil Nadu', 9.2876, 79.3129, 8),
    ('Munnar', 'Kerala', 10.0889, 77.0595, 12), ('Thekkady', 'Kerala', 9.6031, 77.1615, 8),
    ('Varkala', 'Kerala', 8.7379, 76.7163, 5), ('Kovalam', 'Kerala', 8.3988, 76.9784, 4),
    ('Alappuzha', 'Kerala', 9.4981, 76.3388, 10), ('Kumarakom', 'Kerala', 9.6175, 76.4301, 7),
    ('Wayanad', 'Kerala', 11.6854, 76.1320, 25), ('Fort Kochi', 'Kerala', 9.9658, 76.2421, 3),
    ('Vagamon', 'Kerala', 9.6863, 76.9052, 6),
    ('Coorg (Madikeri)', 'Karnataka', 12.4244, 75.7382, 22), ('Chikkamagaluru', 'Karnataka', 13.3161, 75.7720, 15),
    ('Gokarna', 'Karnataka', 14.5479, 74.3188, 7), ('Hampi', 'Karnataka', 15.3350, 76.4600, 8),
    ('Kabini', 'Karnataka', 11.9530, 76.3500, 10),
    ('Lonavala', 'Maharashtra', 18.7546, 73.4062, 8), ('Mahabaleshwar', 'Maharashtra', 17.9307, 73.6477, 8),
    ('Panchgani', 'Maharashtra', 17.9250, 73.8000, 4), ('Matheran', 'Maharashtra', 18.9866, 73.2707, 4),
    ('Alibaug', 'Maharashtra', 18.6414, 72.8722, 10), ('Tarkarli', 'Maharashtra', 16.0167, 73.4667, 6),
    ('Mount Abu', 'Rajasthan', 24.5926, 72.7156, 7), ('Pushkar', 'Rajasthan', 26.4897, 74.5511, 5),
    ('Ranthambore', 'Rajasthan', 26.0173, 76.3500, 14), ('Jaisalmer', 'Rajasthan', 26.9157, 70.9083, 18),
    ('Khajuraho', 'Madhya Pradesh', 24.8318, 79.9199, 7), ('Pachmarhi', 'Madhya Pradesh', 22.4674, 78.4346, 7),
    ('Kanha', 'Madhya Pradesh', 22.3345, 80.6115, 25), ('Bandhavgarh', 'Madhya Pradesh', 23.7000, 81.0333, 15),
    ('Havelock Island', 'Andaman & Nicobar', 11.9761, 92.9876, 12), ('Neil Island', 'Andaman & Nicobar', 11.8320, 93.0500, 6),
    ('Puri', 'Odisha', 19.8135, 85.8312, 8), ('Bodh Gaya', 'Bihar', 24.6961, 84.9869, 5),
    ('Vrindavan', 'Uttar Pradesh', 27.5650, 77.6593, 5), ('Ayodhya', 'Uttar Pradesh', 26.7922, 82.1998, 8),
    ('Somnath', 'Gujarat', 20.8880, 70.4012, 5), ('Dwarka', 'Gujarat', 22.2442, 68.9685, 6),
    ('Palolem', 'Goa', 15.0100, 74.0232, 4), ('Agonda', 'Goa', 15.0434, 73.9877, 3), ('Anjuna', 'Goa', 15.5736, 73.7406, 2.5),
    ('Baga', 'Goa', 15.5553, 73.7517, 1.5), ('Vagator', 'Goa', 15.6012, 73.7356, 2), ('Arambol', 'Goa', 15.6869, 73.7046, 3),
    ('Morjim', 'Goa', 15.6290, 73.7290, 2.5), ('Ashwem & Mandrem', 'Goa', 15.6520, 73.7170, 2.5),
    ('Colva', 'Goa', 15.2799, 73.9223, 3), ('Benaulim', 'Goa', 15.2580, 73.9280, 2.5),
]

HILL = [('Shimla', 31.1048, 77.1734), ('Manali', 32.2432, 77.1892), ('Mussoorie', 30.4598, 78.0644), ('Nainital', 29.3803, 79.4636),
        ('Darjeeling', 27.0410, 88.2663), ('Gangtok', 27.3389, 88.6065), ('Ooty', 11.4102, 76.6950), ('Kodaikanal', 10.2381, 77.4892),
        ('Munnar', 10.0889, 77.0595), ('Coorg', 12.4244, 75.7382), ('Mount Abu', 24.5926, 72.7156), ('Lonavala', 18.7546, 73.4062),
        ('Mahabaleshwar', 17.9307, 73.6477), ('Matheran', 18.9866, 73.2707), ('Shillong', 25.5788, 91.8933), ('Dalhousie', 32.5387, 75.9710),
        ('Dharamshala', 32.2190, 76.3234), ('Kasauli', 30.8986, 76.9653), ('Auli', 30.5280, 79.5660), ('Kalimpong', 27.0594, 88.4695),
        ('Yercaud', 11.7753, 78.2093), ('Coonoor', 11.3530, 76.7959), ('Wayanad', 11.6854, 76.1320), ('Chikkamagaluru', 13.3161, 75.7720),
        ('Pachmarhi', 22.4674, 78.4346), ('Araku', 18.3273, 82.8775), ('Saputara', 20.5747, 73.7489), ('Lansdowne', 29.8377, 78.6871),
        ('Almora', 29.5971, 79.6591), ('Ranikhet', 29.6434, 79.4322), ('Mukteshwar', 29.4722, 79.6479), ('Tawang', 27.5860, 91.8590),
        ('Vagamon', 9.6863, 76.9052), ('Thekkady', 9.6031, 77.1615), ('Panchgani', 17.9250, 73.8000), ('Chail', 30.9667, 77.2000),
        ('Pelling', 27.3000, 88.2400), ('Cherrapunji', 25.2702, 91.7323), ('Horsley Hills', 13.6600, 78.4000), ('Kotagiri', 11.4210, 76.8620)]
HILL_STATES = {'Himachal Pradesh', 'Sikkim', 'Ladakh', 'Arunachal Pradesh', 'Meghalaya', 'Nagaland', 'Mizoram'}

BEACH = [('Calangute', 15.5440, 73.7553), ('Baga', 15.5553, 73.7517), ('Anjuna', 15.5736, 73.7406), ('Vagator', 15.6012, 73.7356),
         ('Arambol', 15.6869, 73.7046), ('Morjim', 15.6290, 73.7290), ('Candolim', 15.5180, 73.7620), ('Colva', 15.2799, 73.9223),
         ('Benaulim', 15.2580, 73.9280), ('Palolem', 15.0100, 74.0232), ('Agonda', 15.0434, 73.9877), ('Cavelossim', 15.1720, 73.9420),
         ('Majorda', 15.3080, 73.9110), ('Mandrem', 15.6590, 73.7140), ('Gokarna', 14.5479, 74.3188), ('Murudeshwar', 14.0940, 74.4840),
         ('Malpe', 13.3500, 74.7030), ('Varkala', 8.7379, 76.7163), ('Kovalam', 8.3988, 76.9784), ('Marari', 9.6000, 76.3000),
         ('Cherai', 10.1416, 76.1783), ('Fort Kochi', 9.9658, 76.2421), ('Puri', 19.8000, 85.8250), ('Konark', 19.8876, 86.0945),
         ('Gopalpur', 19.2580, 84.9050), ('Digha', 21.6266, 87.5074), ('Mandarmani', 21.6600, 87.7000), ('Puducherry', 11.9340, 79.8350),
         ('Mahabalipuram', 12.6208, 80.1945), ('Kanyakumari', 8.0883, 77.5385), ('Rameswaram', 9.2876, 79.3129), ('Vizag', 17.7140, 83.3230),
         ('Havelock', 11.9761, 92.9876), ('Neil', 11.8320, 93.0500), ('Port Blair', 11.6234, 92.7265), ('Diu', 20.7144, 70.9874),
         ('Daman', 20.4140, 72.8320), ('Alibaug', 18.6414, 72.8722), ('Kashid', 18.4400, 72.9100), ('Ganpatipule', 17.1480, 73.2660),
         ('Tarkarli', 16.0167, 73.4667), ('Juhu', 19.0988, 72.8267), ('Mandvi', 22.8250, 69.3530), ('Dwarka', 22.2442, 68.9685),
         ('Tithal', 20.5950, 72.9000), ('Kannur', 11.8600, 75.3600), ('Bekal', 12.3920, 75.0330), ('Kapu', 13.2200, 74.7400),
         ('Ashwem', 15.6450, 73.7200), ('Bogmalo', 15.3700, 73.8350), ('Miramar', 15.4800, 73.8070), ('Karwar', 14.8100, 74.1300)]

WILD = [('Ranthambore', 26.0173, 76.3500), ('Jim Corbett', 29.5300, 78.7747), ('Kanha', 22.3345, 80.6115), ('Bandhavgarh', 23.7000, 81.0333),
        ('Pench', 21.7000, 79.3000), ('Tadoba', 20.2500, 79.3300), ('Kabini', 11.9530, 76.3500), ('Bandipur', 11.6700, 76.6300),
        ('Gir', 21.1240, 70.8240), ('Kaziranga', 26.5775, 93.1711), ('Periyar', 9.4650, 77.2300), ('Sundarbans', 21.9497, 88.9000),
        ('Satpura', 22.5000, 78.1500), ('Dudhwa', 28.5000, 80.6800), ('Sariska', 27.3300, 76.4000), ('Nagarhole', 12.0500, 76.1500),
        ('Dandeli', 15.2500, 74.6200), ('Masinagudi', 11.5700, 76.6400)]

PILGRIM = [('Varanasi', 25.3109, 83.0107), ('Haridwar', 29.9457, 78.1642), ('Rishikesh', 30.0869, 78.2676), ('Tirupati', 13.6288, 79.4192),
           ('Shirdi', 19.7645, 74.4762), ('Puri', 19.8135, 85.8312), ('Amritsar', 31.6200, 74.8765), ('Vrindavan', 27.5650, 77.6593),
           ('Mathura', 27.4924, 77.6737), ('Ayodhya', 26.7922, 82.1998), ('Ujjain', 23.1765, 75.7885), ('Bodh Gaya', 24.6961, 84.9869),
           ('Katra', 32.9917, 74.9319), ('Dwarka', 22.2442, 68.9685), ('Somnath', 20.8880, 70.4012), ('Madurai', 9.9195, 78.1193),
           ('Rameswaram', 9.2876, 79.3129), ('Ajmer', 26.4499, 74.6399), ('Pushkar', 26.4897, 74.5511), ('Guruvayur', 10.5946, 76.0410),
           ('Kedarnath', 30.7346, 79.0669), ('Badrinath', 30.7433, 79.4938), ('Omkareshwar', 22.2450, 76.1510), ('Nashik', 20.0063, 73.7900)]

METROS = {'Mumbai', 'Delhi', 'New Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Gurugram', 'Noida', 'Navi Mumbai', 'Ahmedabad'}
PREMIUM_DEST = {'Udaipur', 'Jaipur', 'Jodhpur', 'Jaisalmer', 'Agra', 'Manali', 'Shimla', 'Rishikesh', 'Leh', 'Darjeeling', 'Gangtok', 'Munnar',
                'Ooty', 'Coorg (Madikeri)', 'Gulmarg', 'Srinagar', 'Pahalgam', 'Mussoorie', 'Nainital', 'Kodaikanal', 'Fort Kochi', 'Kochi',
                'Alappuzha', 'Kumarakom', 'Havelock Island', 'Neil Island', 'Port Blair', 'Puducherry', 'Mahabalipuram', 'Alibaug', 'Lonavala',
                'Mahabaleshwar', 'Varkala', 'Kovalam', 'Gokarna', 'Hampi', 'McLeod Ganj', 'Dharamshala', 'Kasauli', 'Auli', 'Jim Corbett',
                'Ranthambore', 'Wayanad', 'Thekkady', 'Shillong', 'Pushkar', 'Mount Abu', 'Khajuraho', 'Varanasi', 'Amritsar'}

LUX_BRANDS = [
    (r'\b(storii|itc hotels|taj|oberoi|leela|ritz|four seasons|st\.? regis|jw marriott|grand hyatt|park hyatt|conrad|raffles|fairmont|kempinski|shangri|'
     r'trident|itc grand|itc maratha|itc maurya|itc gardenia|itc kakatiya|itc sonar|itc mughal|itc rajputana|evolve back|six senses|aman|'
     r'alila|anantara|w goa|umaid|rambagh|falaknuma|vivanta|westin|sheraton grand|le meridien|ja?w marriott|the lalit|andaz|sofitel|'
     r'hyatt regency|marriott|welcomhotel|novotel|radisson blu|hilton|renaissance|pullman|courtyard|crowne plaza)\b', 5),
    (r'\b(radisson|holiday inn|hyatt place|hyatt centric|four points|doubletree|fortune|lemon tree premier|the park|park plaza|ramada|'
     r'country inn|fairfield|aloft|club mahindra|sterling|best western|royal orchid|regenta|the fern|sarovar|clarks|lords|keys|mayfair|'
     r'gateway|seleqtions|ibis styles|tulip inn|golden tulip|svenska|accord|grand mercure|mercure|wyndham|trident)\b', 4),
    (r'\b(lemon tree|red fox|ibis|ginger|treebo|fabhotel|fab hotel|bloomrooms|bloom hotel|keys lite|citrus|pride|zone by the park|'
     r'comfort inn|econo lodge|sitaram|hotel 9)\b', 3),
    (r'\b(oyo|capital o|collection o|townhouse|spot on|silverkey|flagship)\b', 2),
]

INSTITUTIONAL = re.compile(
    r"\b(boys?|girls?|ladies|gents|men'?s|women'?s|womens|mens|student|students|scholars?|post[- ]?matric|pre[- ]?matric|"
    r"b\.?c\.?\s|s\.?c\.?/s\.?t|sc[ /-]st|obc|tribal|welfare|ashram school|hostel\s*(no\.?)?\s*[0-9ivx]+\b|block\b|wing\b|"
    r"hall\s*[0-9]|phd|pg\b|p\.g\.|paying guest|nursing|medical|college|university|iit\b|nit\b|iiit|iim\b|aiims|school|institute|"
    r"campus|faculty|staff|quarters?|training|govt\.?|government|officers?|officer's|circuit house|dak bungalow|inspection bungalow|"
    r"rest ?house|forest rest|pwd\b|i\.b\.|transit (camp|facility|house|accommodation)|army|military|mess\b|police|railway|"
    r"retiring room|colony|community hall|temple|gurudwara|gurdwara|church|mosque|masjid|matha?\b|mandir|anganwadi|hospital|bsnl|"
    r"office\b|abandoned|temporary|shepherd|goth\b|settlement|dormitory\s*\d|dorm\s*\d|working women|bachelor|cadet|ncc\b|"
    r"seminary|convent|orphanage|old age|vridh|niketan|sadan|bhawan|bhavan|sainik|trust\b|samaj|samiti|kalyan|charitable|"
    r"under construction|closed|demolished|labour|labor|camp office|guest house of|gh no|type[- ]?[iv]+\b|annexe\s*\d)",
    re.I)
EATERY = re.compile(r'\b(restaurant|restro|dhaba|bhojanalaya?|bhojnalaya?|tiffins?|sweets?|bakery|bakers|bakes|biryani|biriyani|meals|canteen|tea stall|'
                    r'chai|chaya|juice|cafe|café|cafeteria|veg\b|non[- ]?veg|fast food|food court|darshini|kitchen|bar\b|wine|liquor|beer|'
                    r'foods?|catering|caterers|cool ?bar|cool drinks|snacks|shawarma|pizza|burger|fried chicken|ice ?cream|parlou?r|'
                    r'thattukada|kada\b|mess\b|eatery|dine|dining|bhavan|vilas cafe|udupi|sagar ratna|haldiram|kfc|mcdonald|domino)\b', re.I)
LODGING_WORDS = re.compile(r'\b(inn|residency|lodge|rooms?|stay|stays|resort|suites?|palace|regency|continental|international|grand|'
                           r'comforts?|tourist home|guest|hotel and|boarding|lodging|cottages?|homestay|villa)\b', re.I)
GENERIC = {'hotel', 'hostel', 'guest house', 'guesthouse', 'resort', 'lodge', 'motel', 'homestay', 'home stay', 'villa', 'apartment',
           'apartments', 'hotels', 'cottage', 'cottages', 'dormitory', 'rest house', 'tourist lodge', 'resorts', 'guest house.', 'inn',
           'chalet', 'hut', 'camp', 'tent', 'bungalow', 'house', 'home', 'room', 'rooms', 'pg', 'stay'}
BACKPACKER = re.compile(r'(zostel|hosteller|moustache|gostops|go stops|madpackers|backpacker|bunkie|bunk|whoopers|hostel crowd|joey|'
                        r'vedanta wake up|wanderers|nomad|roadhouse|hippie|yha|\bstops\b|crash pad|dorms?\b|'
                        r'hostelling|bloomsbury|tribe|wander|traveller|traveler|tourist hostel|international hostel|'
                        r'riverside|backyard|bohemian|stoned|trippin|happy|social|lost|bunks?|bed ?& ?bunk|cozy|cosy)', re.I)
TOURIST_HOSTEL_OK = re.compile(r'(hostel|backpack|dorm|bunk)', re.I)
HOSTEL_BAD = re.compile(r'(adivasi|ashram|hostel[- ]?\d|hostel\s+[a-h]\b|old hostel|new hostel|pg hostel|main hostel|mega hostel|'
                        r'hostel block|international students|research|scholar|nurses|sainik|kendriya|navodaya|vidyalaya|'
                        r'\bdr\.?\s|ambedkar|nehru|gandhi|vivekanand|tagore|bhagat singh|kalam|malviya|sarojini|kasturba|'
                        r'jawahar|indira|rajiv|\bhall\b|sai hostel|ladies|working)', re.I)
APT_OK = re.compile(r'(service|serviced|suites?|stays?|holiday|homestay|home stay|villa|bnb|b&b|retreat|cottage|tourist home|'
                    r'residency|inn\b|hotel|resort|airbnb|getaway|guest|vacation|studio|homes)', re.I)
HUT_OK = re.compile(r'(lodge|homestay|home stay|hut|cottage|tourist|camp|trekker|hotel|resort|guest|inn|stay|bungalow|retreat|chalet|villa)', re.I)
BAD_RESORT = re.compile(r'(golf course|water ?park|amusement|stadium|cricket|marriage hall|banquet|lawn|garden$|function hall|kalyana mandapam|'
                        r'party hall|convention|farm house$|club house|sports)', re.I)
CODE_NAME = re.compile(r'^[A-Z]{1,4}[- ]?\d{1,5}[A-Z]?$', re.I)


def strip_accents(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def h(*parts):
    return int(hashlib.md5('|'.join(map(str, parts)).encode()).hexdigest()[:12], 16)


def hav(lat1, lng1, lat2, lng2):
    p = math.pi / 180
    a = (math.sin((lat2 - lat1) * p / 2) ** 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lng2 - lng1) * p / 2) ** 2)
    return 12742 * math.asin(math.sqrt(a))


def clean_name(n):
    n = n.strip().strip('"').strip()
    n = re.sub(r'\s+', ' ', n)
    n = n.replace('&amp;', '&')
    # Title-case shouty or all-lower names
    letters = [c for c in n if c.isalpha()]
    if letters and (all(c.isupper() for c in letters) or all(c.islower() for c in letters)) and len(n) > 3:
        n = ' '.join(w if (len(w) <= 3 and w.isupper() and w not in ('THE', 'AND', 'INN', 'SPA')) else w.capitalize() for w in n.split(' '))
        n = re.sub(r'\bAnd\b', 'and', n)
    n = re.sub(r'\bhotel\b', 'Hotel', n)
    n = re.sub(r'\.{2,}$', '', n).strip(' ,-')
    return n


def main():
    rows = list(csv.DictReader(open(os.path.join(DATA, 'osm-india-stays.tsv'), encoding='utf-8', newline=''), delimiter='\t', quoting=csv.QUOTE_NONE))
    cities = json.load(open(os.path.join(DATA, 'in_cities.json'), encoding='utf-8'))
    for c in cities:
        nm = strip_accents(c['n'])
        c['n'] = RENAME.get(nm, nm)
        c['s'] = STATES.get(c['a'], '')
        if c['a'] == '07':
            c['n'] = 'New Delhi' if c['p'] > 1_000_000 else c['n']
    # spatial grid for cities
    grid = collections.defaultdict(list)
    for c in cities:
        grid[(int(c['lat'] * 2), int(c['lng'] * 2))].append(c)

    def near_cities(lat, lng, km):
        out = []
        gi, gj = int(lat * 2), int(lng * 2)
        rng = max(1, int(km / 50) + 1)
        for di in range(-rng, rng + 1):
            for dj in range(-rng, rng + 1):
                for c in grid.get((gi + di, gj + dj), []):
                    d = hav(lat, lng, c['lat'], c['lng'])
                    if d <= km:
                        out.append((d, c))
        out.sort(key=lambda x: x[0])
        return out

    METRO_R = [('Mumbai', 'Maharashtra', 19.0330, 72.8500, 17), ('Bengaluru', 'Karnataka', 12.9716, 77.5946, 17),
               ('Hyderabad', 'Telangana', 17.4065, 78.4772, 17), ('Chennai', 'Tamil Nadu', 13.0600, 80.2500, 15),
               ('Kolkata', 'West Bengal', 22.5626, 88.3630, 11), ('Pune', 'Maharashtra', 18.5246, 73.8786, 12),
               ('Ahmedabad', 'Gujarat', 23.0300, 72.5800, 12), ('Kochi', 'Kerala', 9.9816, 76.2999, 13),
               ('Jaipur', 'Rajasthan', 26.9124, 75.7873, 12), ('Lucknow', 'Uttar Pradesh', 26.8467, 80.9462, 12),
               ('Gurugram', 'Haryana', 28.4595, 77.0266, 11), ('Noida', 'Uttar Pradesh', 28.5355, 77.3910, 10),
               ('Chandigarh', 'Chandigarh', 30.7333, 76.7794, 7), ('Thiruvananthapuram', 'Kerala', 8.5241, 76.9366, 9),
               ('Panaji', 'Goa', 15.4909, 73.8278, 4)]

    def assign_city(lat, lng, osm_city, osm_state):
        for (nm, st, dlat, dlng, r) in DESTINATIONS + METRO_R:
            if abs(lat - dlat) < 0.3 and abs(lng - dlng) < 0.3 and hav(lat, lng, dlat, dlng) <= r:
                return nm, st
        cand = near_cities(lat, lng, 60)
        state = None
        if cand:
            state = cand[0][1]['s']
        if state == 'Delhi':
            return 'New Delhi', 'Delhi'
        if osm_city and re.search(r'[A-Za-z]', osm_city) and len(osm_city) < 30:
            nm = RENAME.get(strip_accents(osm_city.strip().title()), strip_accents(osm_city.strip().title()))
            if nm.lower() in ('delhi', 'new delhi'):
                nm = 'New Delhi'
            if nm.lower() in ('bangalore', 'bengaluru', 'bengaluru urban'):
                nm = 'Bengaluru'
            if nm.lower() in ('cochin', 'ernakulam'):
                nm = 'Kochi'
            if nm.lower() in ('bombay',):
                nm = 'Mumbai'
            st = osm_state.strip().title() if osm_state and re.search(r'[A-Za-z]', osm_state) else state
            if st and st.lower() in [s.lower() for s in STATES.values()]:
                st = next(s for s in STATES.values() if s.lower() == st.lower())
            elif state:
                st = state
            return nm, st or ''
        if not cand:
            far = near_cities(lat, lng, 250)
            if not far:
                return None, None
            return far[0][1]['n'], far[0][1]['s']
        close = [x for x in cand if x[0] <= 8]
        if close:
            # prefer the bigger town if two are both close
            close.sort(key=lambda x: (x[0] > 3, -x[1]['p']))
            return close[0][1]['n'], close[0][1]['s']
        mid = [x for x in cand if x[0] <= 25 and x[1]['p'] >= 50000]
        if mid:
            mid.sort(key=lambda x: -x[1]['p'])
            return mid[0][1]['n'], mid[0][1]['s']
        return cand[0][1]['n'], cand[0][1]['s']

    kept = []
    reasons = collections.Counter()
    for r in rows:
        name = r['name'] or ''
        if not re.search(r'[A-Za-z]', name):
            if r['name:en'] and re.search(r'[A-Za-z]', r['name:en']):
                name = r['name:en']
            else:
                reasons['nonlatin'] += 1
                continue
        name = clean_name(name)
        low = name.lower().strip(' .')
        tour, leis = r['tourism'], r['leisure']
        if not r['@lat']:
            reasons['nocoord'] += 1
            continue
        lat_, lng_ = float(r['@lat']), float(r['@lon'])
        lat, lng = lat_, lng_
        if False or len(name) < 4 or low in GENERIC or CODE_NAME.match(name) or re.match(r'^[\d\s\-/#.,]+$', name):
            reasons['generic'] += 1
            continue
        if INSTITUTIONAL.search(name) and not re.search(r'(zostel|hosteller|backpacker|resort|palace|heritage|homestay)', low):
            reasons['institutional'] += 1
            continue
        if re.search(r'\b(dharam|dharm)sh?ala$|\bsatram\b|choultry|bhakt nivas|musafir khana|musafirkhana|sarai$|serai$', low):
            reasons['dharamshala'] += 1
            continue
        if tour == 'hotel' and EATERY.search(name) and not LODGING_WORDS.search(name) and not r['stars']:
            reasons['eatery'] += 1
            continue
        if tour == 'hostel' and HOSTEL_BAD.search(name):
            reasons['hostel-institutional'] += 1
            continue
        if tour == 'hotel' and not r['stars'] and r['addr:state'] == '' and re.match(r'^(hotel|new hotel|sree|sri|hotel sree|hotel sri)\s+[a-z]+$', low) \
                and 8.0 < lat_ < 13.6 and 74.8 < lng_ < 80.5:
            # Kerala / Tamil Nadu: "Hotel <Name>" is very often an eatery in OSM
            reasons['south-eatery-heuristic'] += 1
            continue
        if tour == 'apartment' and not APT_OK.search(name):
            reasons['apartment-residential'] += 1
            continue
        if tour in ('alpine_hut',) and not HUT_OK.search(name):
            reasons['hut'] += 1
            continue
        if leis == 'resort' and BAD_RESORT.search(name):
            reasons['bad-resort'] += 1
            continue
        if tour == '' and leis != 'resort':
            reasons['other'] += 1
            continue
        if tour in ('attraction', 'camp_site'):
            tour = ''
        kept.append(dict(r, name=name, lat=lat, lng=lng, tour=tour, leis=leis))

    # de-duplicate: same normalised name within ~400 m
    seen = {}
    deduped = []
    for k in kept:
        key = re.sub(r'[^a-z0-9]', '', k['name'].lower())
        cell = (key, round(k['lat'] * 100), round(k['lng'] * 100))
        if cell in seen:
            reasons['dup'] += 1
            continue
        seen[cell] = 1
        deduped.append(k)

    types = ['Hotel', 'Resort', 'Heritage', 'Hostel', 'Motel', 'Lodge', 'Guest house', 'Homestay', 'Villa', 'Apartment']
    TAGS = ['romantic', 'hill', 'beach', 'heritage', 'budget', 'luxury', 'family', 'business', 'wildlife', 'pilgrimage', 'workation', 'pool']

    def stay_type(k):
        n = k['name'].lower()
        t = k['tour']
        if t == 'hostel':
            return 'Hostel'
        if t == 'motel':
            return 'Motel'
        if re.search(r'\b(haveli|heritage|castle|kothi|rajmahal|fort palace|garh palace|garh fort|bagh palace)\b', n) and t in ('hotel', 'guest_house', ''):
            return 'Heritage'
        if re.search(r'\b(palace|fort|mahal|vilas|garh)\b', n) and not n.startswith('hotel') and k.get('_state') in ('Rajasthan', 'Madhya Pradesh', 'Gujarat') \
                and t in ('hotel', 'guest_house', ''):
            return 'Heritage'
        if re.search(r'home ?stay|homestay|farm ?stay|bnb|b&b|bed and breakfast|bed & breakfast', n):
            return 'Homestay'
        if k['leis'] == 'resort' or re.search(r'\bresorts?\b|\bspa\b|retreat', n):
            return 'Resort'
        if re.search(r'\bvillas?\b|bungalow', n) or (t == 'chalet' and re.search(r'villa|bungalow', n)):
            return 'Villa'
        if re.search(r'\blodge\b|tourist home|yatri niwas|tourist bungalow|\bcamps?\b|cottages?|\bhuts?\b|tents?\b|jungle|forest', n) or t in ('alpine_hut', 'chalet'):
            return 'Lodge'
        if t == 'guest_house':
            return 'Guest house'
        if t == 'apartment':
            return 'Apartment'
        return 'Hotel'

    out_rows = []
    city_idx = {}
    city_list = []
    counts = collections.Counter()
    for k in deduped:
        city, state = assign_city(k['lat'], k['lng'], k['addr:city'], k['addr:state'])
        if not city or not state:
            reasons['no-city'] += 1
            continue
        k['_state'] = state
        t = stay_type(k)
        destination = city in PREMIUM_DEST or city in METROS or any(city == d[0] for d in DESTINATIONS)
        if t == 'Hostel' and not (BACKPACKER.search(k['name']) or (destination and TOURIST_HOSTEL_OK.search(k['name']))):
            reasons['hostel-not-tourist'] += 1
            continue
        n = k['name']
        low = n.lower()
        seed = h(k['@type'], k['@id'])
        # star class
        stars = 0
        brand_stars = 0
        for rx, st in LUX_BRANDS:
            if re.search(rx, low):
                brand_stars = st
                break
        m = re.match(r'\s*([1-7])', k['stars'] or '')
        if m:
            stars = min(5, int(m.group(1)))
            if brand_stars >= 4 and stars <= 2:
                stars = brand_stars
        else:
            stars = brand_stars
        if t in ('Hostel', 'Guest house', 'Homestay', 'Lodge', 'Motel'):
            stars = min(stars, 3)
        if not stars:
            roll = seed % 100
            if t == 'Hotel':
                if destination:
                    stars = 1 if roll < 10 else 2 if roll < 42 else 3 if roll < 86 else 4 if roll < 98 else 5
                else:
                    stars = 1 if roll < 18 else 2 if roll < 60 else 3
            elif t == 'Resort':
                stars = 3 if roll < 58 else 4 if roll < 93 else 5
            elif t == 'Heritage':
                stars = 3 if roll < 65 else 4 if roll < 93 else 5
            elif t in ('Villa', 'Apartment'):
                stars = 3 if roll < 60 else 4
            elif t in ('Hostel', 'Guest house', 'Homestay', 'Lodge', 'Motel'):
                stars = 1 if roll < 25 else 2 if roll < 75 else 3
        # tags
        tags = set()
        lat, lng = k['lat'], k['lng']
        if state in HILL_STATES or (state == 'Uttarakhand' and lat > 29.35) or (state == 'Jammu & Kashmir' and lat > 33.0) \
                or (state == 'West Bengal' and lat > 26.8) \
                or any(abs(lat - a) < 0.3 and abs(lng - b) < 0.3 and hav(lat, lng, a, b) < 18 for _, a, b in HILL):
            tags.add('hill')
        if any(abs(lat - a) < 0.15 and abs(lng - b) < 0.15 and hav(lat, lng, a, b) < 4.5 for _, a, b in BEACH) or \
                (state == 'Goa' and lng < 73.95 and t != 'Apartment') or re.search(r'\bbeach|sea ?view|seaside|ocean|coast', low):
            tags.add('beach')
        if any(abs(lat - a) < 0.5 and abs(lng - b) < 0.5 and hav(lat, lng, a, b) < 30 for _, a, b in WILD) or \
                re.search(r'jungle|wildlife|safari|tiger|forest|wilderness', low):
            tags.add('wildlife')
        if any(abs(lat - a) < 0.15 and abs(lng - b) < 0.15 and hav(lat, lng, a, b) < 8 for _, a, b in PILGRIM):
            tags.add('pilgrimage')
        if t == 'Heritage':
            tags.add('heritage')
        if city in METROS or (stars >= 4 and t == 'Hotel' and city not in PREMIUM_DEST):
            if t in ('Hotel', 'Apartment'):
                tags.add('business')
        if t in ('Resort', 'Villa') or re.search(r'family', low):
            tags.add('family')
        if t in ('Apartment', 'Homestay', 'Villa') and (('hill' in tags) or ('beach' in tags)):
            tags.add('workation')
        romantic_name = re.search(r'honeymoon|romantic|couple|retreat|\bspa\b|lake ?view|lakeside|riverside|river ?view|treehouse|tree house|'
                                  r'boutique|palace|villa|cottage|valley view|sunset|paradise|bliss|serene|nest|hideaway|haven', low)
        if (t in ('Resort', 'Villa', 'Heritage') and stars >= 3) or (('hill' in tags or 'beach' in tags) and stars >= 4) or \
                (romantic_name and t not in ('Hostel', 'Motel', 'Apartment')):
            tags.add('romantic')
        # price model (base room, per night, before GST)
        r01 = (seed >> 8) % 1000 / 1000
        base = {
            'Hotel': {1: (850, 1500), 2: (1300, 2500), 3: (2300, 4600), 4: (4400, 8200), 5: (8500, 19000)},
            'Resort': {3: (3200, 6000), 4: (5500, 11000), 5: (11000, 26000)},
            'Heritage': {3: (3000, 6000), 4: (5500, 12000), 5: (12000, 32000)},
            'Villa': {3: (6000, 12000), 4: (11000, 26000)},
            'Apartment': {3: (2200, 4200), 4: (3800, 6800)},
            'Hostel': {1: (399, 600), 2: (550, 850), 3: (750, 1100)},
            'Guest house': {1: (800, 1300), 2: (1100, 2000), 3: (1800, 3000)},
            'Homestay': {1: (1100, 1800), 2: (1500, 2800), 3: (2500, 4500)},
            'Lodge': {1: (700, 1200), 2: (1000, 1900), 3: (1800, 3600)},
            'Motel': {1: (1000, 1500), 2: (1300, 2200), 3: (2000, 3200)},
        }[t]
        lo, hi = base.get(stars) or base[max(x for x in base if x <= max(stars, min(base)))]
        price = lo + (hi - lo) * (r01 ** 1.3)
        if city in METROS:
            price *= 1.22
        elif city in PREMIUM_DEST:
            price *= 1.15
        if 'beach' in tags and state == 'Goa':
            price *= 1.08
        if 'wildlife' in tags and t in ('Resort', 'Lodge'):
            price *= 1.25
        if not (city in METROS or city in PREMIUM_DEST) and t == 'Hotel' and stars <= 3:
            price *= 0.88
        price = int(round(price / 50.0) * 50) - (1 if (seed % 3 == 0 and price > 1000) else 0)
        price = max(349, price)
        if price < 2000:
            tags.add('budget')
        if stars == 5 or price >= 10000:
            tags.add('luxury')
        if t in ('Resort', 'Villa', 'Heritage') and stars >= 4:
            tags.add('pool')
        rating = 3.4 + 0.18 * stars + ((seed >> 20) % 100) / 100 * 0.75
        rating = round(min(4.9, max(3.2, rating)), 1)
        reviews = int(8 + math.exp(((seed >> 28) % 1000) / 1000 * 6.2) * (1 + stars / 3))
        bits = 0
        for tg in tags:
            bits |= 1 << TAGS.index(tg)
        if city not in city_idx:
            city_idx[city] = len(city_list)
            city_list.append([city, state or ''])
        counts[t] += 1
        oid = ('n' if k['@type'] == 'node' else 'w' if k['@type'] == 'way' else 'r') + k['@id']
        out_rows.append([oid, n, types.index(t), round(lat, 4), round(lng, 4), stars, city_idx[city], price,
                         int(round(rating * 10)), reviews, bits])

    print('kept', len(out_rows), dict(counts), file=sys.stderr)
    print('reasons', dict(reasons), file=sys.stderr)
    out = {
        'v': 1,
        'generated': '2026-10-14',
        'source': 'OpenStreetMap contributors (ODbL 1.0) via Overpass API; prices, ratings and star class are Stay-Smart estimates',
        'types': types,
        'tags': TAGS,
        'cities': city_list,
        'cols': ['id', 'name', 'type', 'lat', 'lng', 'stars', 'city', 'price', 'rating10', 'reviews', 'tagBits'],
        'rows': out_rows,
    }
    os.makedirs(os.path.join(ROOT, 'public', 'data'), exist_ok=True)
    json.dump(out, open(os.path.join(ROOT, 'public', 'data', 'hotels-india.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
