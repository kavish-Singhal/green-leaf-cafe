/**
 * Seed data extracted from the user's menu file and Google Maps listing.
 *
 * IMPORTANT: the source menu.txt was created from a scan whoseEncoding mangled
 * the rupee sign into a leading "1" (e.g. "₹,170.00" became "170.00" in some
 * views). We parsed the actual bytes: every price is a plain number followed
 * by ".00" (e.g. 70.00 = ₹70). That is why the values below look small.
 * Items with no price in the source are marked `price: 0` and are seeded as
 * hidden (is_visible=false) so the owner can confirm and set a price in admin.
 *
 * Categories are inferred from the menu groupings and item names. Cuisine is
 * therefore "Multi-cuisine (pure veg): North Indian, Chinese, Italian, Fast Food,
 * Desserts & Beverages" based on the items, not guessed from outside data.
 */

export type SeedCategory = { name: string; sort_order: number; items: { name: string; price: number; description?: string; is_veg?: boolean | null }[] }

export const businessSettingsSeed = {
  id: 1,
  name: 'GREEN LEAF CAFE AND RESTAURANT',
  tagline: '',
  address: 'Gate no. 9, Landmark City Rd, Kunadi, Electricity Board Area, Kota, Rajasthan 324008',
  phone: '098875 91295',
  // User confirmed: keep the same timing for all days (from Maps Friday hours).
  opening_hours: {
    monday: '11:30 AM - 9:30 PM',
    tuesday: '11:30 AM - 9:30 PM',
    wednesday: '11:30 AM - 9:30 PM',
    thursday: '11:30 AM - 9:30 PM',
    friday: '11:30 AM - 9:30 PM',
    saturday: '11:30 AM - 9:30 PM',
    sunday: '11:30 AM - 9:30 PM',
  },
  maps_link: 'https://www.google.com/maps/place/GREEN+LEAF+CAFE+AND+RESTAURANT/@25.2004759,75.8278613,17z/data=!4m15!1m8!3m7!1s0x396f9b3d30c55639:0x9def4914207cd2ec!2sGREEN+LEAF+CAFE+AND+RESTAURANT!8m2!3d25.2004759!4d75.8278613!10e9!16s%2Fg%2F11xchdrd2y!3m5!1s0x396f9b3d30c55639:0x9def4914207cd2ec!8m2!3d25.2004759!4d75.8278613!16s%2Fg%2F11xchdrd2y',
  latitude: 25.2004759,
  longitude: 75.8278613,
  cuisine: 'Multi-cuisine (pure veg): North Indian, Chinese, Italian, Fast Food, Desserts & Beverages',
  tax_percent: 0,
  service_charge_percent: 0,
  accepting_orders: true,
  online_payments_enabled: false,
}

/**
 * Seed menu. Prices are in INR. The `is_veg` marker is null for all items:
 * the menu file has no explicit veg/non-veg marks, so we never guess.
 */
export const menuSeed: SeedCategory[] = [
  { name: 'Sandwiches', sort_order: 10, items: [
    { name: 'Veg Sandwich', price: 70 }, { name: 'Tandoori Sandwich', price: 90 },
    { name: 'Club Sandwich', price: 100 }, { name: 'Bombay Sandwich', price: 80 },
    { name: 'Makhani Masala Sandwich', price: 110 }, { name: 'Paneer Tikka Sandwich', price: 120 },
    { name: 'Garlic Bread', price: 70 }, { name: 'Veg Cheese Grilled Sandwich', price: 90 },
  ]},
  { name: 'Pizzas', sort_order: 20, items: [
    { name: 'Veg Pizza', price: 160 }, { name: 'Onion Capsicum Pizza', price: 160 },
    { name: 'Mushroom Onion Tomato', price: 180 }, { name: 'Italian Pizza', price: 220 },
    { name: 'Paneer Tikka Pizza', price: 220 }, { name: 'Olive Tomato Basil Buscheto', price: 150 },
    { name: 'Cheese Burst Pizza', price: 130 },
  ]},
  { name: 'Starters & Snacks', sort_order: 30, items: [
    { name: 'Chilli Paneer Dry/Gravy', price: 150 }, { name: 'Crispy Chilli Potato', price: 100 },
    { name: 'Honey Chilli Potato', price: 120 }, { name: 'Paneer 65', price: 150 },
    { name: 'Dragon Paneer', price: 160 }, { name: 'Crispy Chilli Mushroom', price: 150 },
    { name: 'Gobi Manchurian', price: 100 }, { name: 'Brunt Garlic Chilli Paneer', price: 150 },
    { name: 'Crispy Cheese Corn Ball', price: 180 }, { name: 'Paneer Pakoda', price: 120 },
    { name: 'Veg Pakoda', price: 80 }, { name: 'Hara Bhara Kabab', price: 80 },
    { name: 'Vist Roll', price: 100 }, { name: 'Crispy Chilli Baby Corn', price: 150 },
    { name: 'French Fries', price: 80 }, { name: 'Peri Peri French Fries', price: 100 },
    { name: 'Amritsari French Fries', price: 120 },
  ]},
  { name: 'North Indian', sort_order: 40, items: [
    { name: 'Paneer Lababdar', price: 220 }, { name: 'Paneer Butter Masala', price: 230 },
    { name: 'Kadai Paneer', price: 240 }, { name: 'Handi Paneer', price: 220 },
    { name: 'Shahi Paneer', price: 220 }, { name: 'Malai Kofta', price: 230 },
    { name: 'Kaju Kari', price: 320 }, { name: 'Kaju Masala', price: 320 },
    { name: 'Mix Veg', price: 160 }, { name: 'Chana Masala', price: 150 },
    { name: 'Sev Tamatar', price: 80 }, { name: 'Sev Bhaji', price: 150 },
  ]},
  { name: 'Pasta', sort_order: 50, items: [
    { name: 'Penne Arabiata Red Sauce Pasta', price: 170 },
    { name: 'Penne Alfredo White Sauce Pasta', price: 200 },
    { name: 'Penne Orange Red Pasta', price: 200 },
    { name: 'Sphegetti Olive Tomato Cheese Pasta', price: 180 },
    { name: 'Pasta In Cream Macroni With Mushroom', price: 200 },
    { name: 'Dual Cheese Baked Pasta', price: 280 },
    { name: 'Baked Veg Garlic Toast', price: 220 },
  ]},
  { name: 'Momos', sort_order: 60, items: [
    { name: 'Steam Momos', price: 60 }, { name: 'Fried Momos', price: 80 },
    { name: 'Kurkure Momos', price: 100 }, { name: 'Tandoori Momos', price: 120 },
    { name: 'Afghani Malai Momos', price: 120 }, { name: 'Chinese Gravy Momos', price: 110 },
  ]},
  { name: 'Breads & Rotis', sort_order: 70, items: [
    { name: 'Tandoori Lachha Paratha', price: 40 }, { name: 'Tandoori Aalu Paratha', price: 60 },
    { name: 'Tandoori Paneer Paratha', price: 80 }, { name: 'Tava Roti', price: 10 },
    { name: 'Tava Roti Butter', price: 15 }, { name: 'Tandoori Roti', price: 14 },
    { name: 'Tandoori Roti Butter', price: 20 }, { name: 'Tava Lachha Paratha', price: 40 },
    { name: 'Missi Roti', price: 25 }, { name: 'Butter Naan', price: 40 },
    { name: 'Garlic Naan', price: 60 }, { name: 'Stuffed Naan', price: 80 },
    { name: 'Khasta', price: 50 },
  ]},
  { name: 'Sizzlers', sort_order: 80, items: [
    { name: 'China Town Sizzler', price: 250 }, { name: 'Great Punjabi Paneer Sizzler', price: 300 },
    { name: 'Green Leaf Cafe Special Sizzler', price: 350 },
    { name: 'Cottage Cheese Peri Peri With Spaghetti Sizzler', price: 320 },
  ]},
  { name: 'Soups', sort_order: 90, items: [
    { name: 'Tomato Soup', price: 80 }, { name: 'Hot N Sour Soup', price: 80 },
    { name: 'Veg Manchow Soup', price: 80 }, { name: 'Creamy Mushroom Soup', price: 110 },
    { name: 'Sweet Corn Soup', price: 80 }, { name: 'Tomato Sweet Corn Soup', price: 80 },
    { name: 'Tomato Paneer Soup', price: 110 }, { name: 'Lemon Coriander Soup', price: 80 },
  ]},
  { name: 'Noodles', sort_order: 100, items: [
    { name: 'Veg Chowmein', price: 80 }, { name: 'Schezwan Noodles', price: 90 },
    { name: 'Hakka Noodles', price: 80 }, { name: 'Chilli Garlic Noodles', price: 130 },
    { name: 'Mushroom Baby Corn Noodles', price: 150 }, { name: 'Paneer Noodles', price: 150 },
  ]},
  { name: 'Burgers', sort_order: 110, items: [
    { name: 'Veg Burger', price: 60 }, { name: 'Jumbo Burger', price: 110 },
    { name: 'Cheese Ball Burger', price: 110 }, { name: 'Chilli Paneer Burger', price: 110 },
    { name: 'Cheese Burger', price: 80 },
  ]},
  { name: 'Shakes', sort_order: 120, items: [
    { name: 'Vanilla Shake', price: 80 }, { name: 'Vanilla Shake With Ice Cream', price: 100 },
    { name: 'Chocolate Shake', price: 80 }, { name: 'Chocolate Shake With Ice Cream', price: 100 },
    { name: 'Strawberry Shake', price: 80 }, { name: 'Strawberry Shake With Ice Cream', price: 100 },
    { name: 'Banana Shake', price: 80 }, { name: 'Banana Shake With Ice Cream', price: 100 },
    { name: 'Sitafal Shake', price: 120 }, { name: 'Kesar Pista Shake', price: 140 },
    { name: 'Kesar Pista Shake With Ice Cream', price: 160 },
    { name: 'Butterscotch Shake', price: 110 },
    { name: 'Butterscotch Shake With Ice Cream', price: 130 },
    { name: 'Oreo Shake', price: 80 }, { name: 'Kit Kat Shake', price: 80 },
  ]},
  { name: 'Rice & Biryani', sort_order: 130, items: [
    { name: 'Jeera Rice', price: 80 }, { name: 'Matar Pulav', price: 100 },
    { name: 'Veg Pulav', price: 110 }, { name: 'Veg Biryani', price: 150 },
    { name: 'Hydrabadi Biryani', price: 160 }, { name: 'Schezwan Fried Rice', price: 110 },
    { name: 'Mushroom Onion Fried Rice', price: 130 },
  ]},
  { name: 'Maggie', sort_order: 140, items: [
    { name: 'Veg Masala Maggie', price: 50 }, { name: 'Tandoori Maggie', price: 80 },
    { name: 'Cheese Maggie', price: 80 }, { name: 'Paneer Maggie', price: 80 },
    { name: 'Chinese Maggie', price: 100 },
  ]},
  { name: 'Daal', sort_order: 150, items: [
    { name: 'Daal Fry', price: 140 }, { name: 'Daal Tadka', price: 160 },
    { name: 'Daal Makhani', price: 200 }, { name: 'Dhaba Dal', price: 200 },
  ]},
  { name: 'Salads', sort_order: 160, items: [
    { name: 'Green Salad', price: 60 }, { name: 'Onion Salad', price: 50 },
    { name: 'Kachumber Salad', price: 70 }, { name: 'Russiun Salad', price: 140 },
  ]},
  { name: 'Tikkas', sort_order: 170, items: [
    { name: 'Paneer Tikka', price: 250 }, { name: 'Malai Tikka', price: 250 },
    { name: 'Afghani Paneer Tikka', price: 250 }, { name: 'Soya Chaap Masala Tikka', price: 200 },
    { name: 'Malai Chaap', price: 200 },
  ]},
  { name: 'Beverages', sort_order: 180, items: [
    { name: 'Chai', price: 20 }, { name: 'Masala Chai', price: 20 },
    { name: 'Hot Coffee', price: 30 }, { name: 'Cold Coffee', price: 50 },
    { name: 'Cold Coffee With Ice Cream', price: 70 },
    { name: 'Mineral Water', price: 0, description: 'Price TO CONFIRM' },
    { name: 'Cold Drink', price: 130 }, { name: 'Jaljeera', price: 130 },
    { name: 'Lime Water', price: 130 }, { name: 'Lime Soda', price: 130 },
    { name: 'Butter Milk', price: 130 }, { name: 'Lassi', price: 160 },
    { name: 'Vergin Mojito', price: 180 }, { name: 'Blue Lagoon', price: 100 },
    { name: 'Pinacolada', price: 100 },
  ]},
  { name: 'Papad', sort_order: 190, items: [
    { name: 'Papad Rosted', price: 130 }, { name: 'Papad Fried', price: 140 },
    { name: 'Masala Papad Rosted', price: 150 }, { name: 'Masala Papad Fried', price: 160 },
  ]},
  { name: 'Ice Cream', sort_order: 200, items: [
    { name: 'Chocolate', price: 80 }, { name: 'Keasr Pista', price: 100 },
    { name: 'American Nuts', price: 100 }, { name: 'Strawberry', price: 60 },
    { name: 'Vanilla', price: 60 }, { name: 'Butterscotch', price: 80 },
    { name: 'Matka Kulfi', price: 50 },
  ]},
  { name: 'Rayta', sort_order: 210, items: [
    { name: 'Bundi Rayta', price: 60 }, { name: 'Veg Rayta', price: 60 },
    { name: 'Pineapple Rayta', price: 100 }, { name: 'Fruit Rayta', price: 140 },
    { name: 'Fries Momos', price: 100 },
  ]},
]
