import { unsplash } from './photos';
import type { StayTag, StayType } from '../types';

const wm = (path: string) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}`;

export interface Destination {
  name: string;
  query: string;
  line: string;
  image: string;
  credit: string;
}

/** Destination photos: Wikimedia Commons (lead images of each place's Wikipedia article) and Unsplash. */
export const DESTINATIONS: Destination[] = [
  { name: 'Goa', query: 'Goa', line: 'Beach shacks to Portuguese villas', image: unsplash('1695411560425-dc6e047fac81', 800), credit: 'Unsplash' },
  {
    name: 'Jaipur',
    query: 'Jaipur',
    line: 'Havelis inside the Pink City',
    image: wm('4/41/East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg/960px-East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg'),
    credit: 'Wikimedia Commons',
  },
  {
    name: 'Udaipur',
    query: 'Udaipur',
    line: 'Palaces on Lake Pichola',
    image: wm('6/6f/Evening_view%2C_City_Palace%2C_Udaipur.jpg/960px-Evening_view%2C_City_Palace%2C_Udaipur.jpg'),
    credit: 'Wikimedia Commons',
  },
  { name: 'Manali', query: 'Manali', line: 'Wooden cottages and café hostels', image: unsplash('1597167231350-d057a45dc868', 800), credit: 'Unsplash' },
  { name: 'Munnar', query: 'Munnar', line: 'Tea-estate bungalows in the mist', image: unsplash('1491497895121-1334fc14d8c9', 800), credit: 'Unsplash' },
  {
    name: 'Leh',
    query: 'Leh',
    line: 'Family guesthouses at 3,500 m',
    image: wm('4/4d/Leh_City_seen_from_Shanti_Stupa.JPG/960px-Leh_City_seen_from_Shanti_Stupa.JPG'),
    credit: 'Wikimedia Commons',
  },
  {
    name: 'Rishikesh',
    query: 'Rishikesh',
    line: 'Riverside hostels and yoga retreats',
    image: wm('7/74/Trayambakeshwar_Temple_VK.jpg/960px-Trayambakeshwar_Temple_VK.jpg'),
    credit: 'Wikimedia Commons',
  },
  { name: 'Darjeeling', query: 'Darjeeling', line: 'Colonial hotels with Kanchenjunga views', image: unsplash('1622308644420-b20142dc993c', 800), credit: 'Unsplash' },
  { name: 'Alappuzha', query: 'Alappuzha', line: 'Backwater resorts and houseboats', image: unsplash('1593693411515-c20261bcad6e', 800), credit: 'Unsplash' },
  {
    name: 'Mumbai',
    query: 'Mumbai',
    line: 'Sea-facing hotels and business stays',
    image: wm('2/2b/Mumbai_Bandra-Worli_Sea_Link.jpg/960px-Mumbai_Bandra-Worli_Sea_Link.jpg'),
    credit: 'Wikimedia Commons',
  },
  {
    name: 'Agra',
    query: 'Agra',
    line: 'Rooms with a view of the Taj',
    image: wm('6/68/Taj_Mahal%2C_Agra%2C_India.jpg/960px-Taj_Mahal%2C_Agra%2C_India.jpg'),
    credit: 'Wikimedia Commons',
  },
  {
    name: 'Varkala',
    query: 'Varkala',
    line: 'Cliff-top cafés above the beach',
    image: 'https://upload.wikimedia.org/wikipedia/commons/4/49/Varkala_Beach%2C_Varkala%2C_Kerala.jpg',
    credit: 'Wikimedia Commons',
  },
];

export interface Category {
  label: string;
  type?: StayType;
  tag?: StayTag;
  image: string;
}

export const CATEGORIES: Category[] = [
  { label: 'Hotels', type: 'Hotel', image: unsplash('1611892440504-42a792e24d32', 480) },
  { label: 'Resorts', type: 'Resort', image: unsplash('1520250497591-112f2f40a3f4', 480) },
  {
    label: 'Heritage & palaces',
    tag: 'heritage',
    image: wm('5/5e/Umaid_Bhawan%2C_Jodhpur.jpg/500px-Umaid_Bhawan%2C_Jodhpur.jpg'),
  },
  { label: 'Hostels', type: 'Hostel', image: unsplash('1555854877-bab0e564b8d5', 480) },
  { label: 'Villas', type: 'Villa', image: unsplash('1613490493576-7fde63acd811', 480) },
  { label: 'Homestays', type: 'Homestay', image: unsplash('1700145382757-b406132cd307', 480) },
  { label: 'Hill stations', tag: 'hill', image: unsplash('1714381639505-e5bab06f295b', 480) },
  { label: 'Beach stays', tag: 'beach', image: unsplash('1540541338287-41700207dee6', 480) },
  { label: 'Romantic', tag: 'romantic', image: unsplash('1784620434437-8b33a3d62638', 480) },
  { label: 'Lodges & camps', type: 'Lodge', image: unsplash('1544646280-e243b3ab7d1e', 480) },
  { label: 'Guest houses', type: 'Guest house', image: unsplash('1566571807426-61eca847576f', 480) },
  {
    label: 'Highway motels',
    type: 'Motel',
    image: wm('1/13/A2B_Motel_in_NH45_Ulundurpet.jpg/500px-A2B_Motel_in_NH45_Ulundurpet.jpg'),
  },
  { label: 'Wildlife', tag: 'wildlife', image: unsplash('1767324672978-f26a05319e63', 480) },
  {
    label: 'Pilgrimage',
    tag: 'pilgrimage',
    image: wm('0/00/Ganga_aarti_haridwar_01.jpg/500px-Ganga_aarti_haridwar_01.jpg'),
  },
  { label: 'Apartments', type: 'Apartment', image: unsplash('1611048267451-e6ed903d4a38', 480) },
];

export const TAG_LABEL: Record<StayTag, string> = {
  romantic: 'Romantic',
  hill: 'Hill station',
  beach: 'Beach',
  heritage: 'Heritage',
  budget: 'Budget',
  luxury: 'Luxury',
  family: 'Family',
  business: 'Business',
  wildlife: 'Wildlife',
  pilgrimage: 'Pilgrimage',
  workation: 'Workation',
  pool: 'Pool',
};
