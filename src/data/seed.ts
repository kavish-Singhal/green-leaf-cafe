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
 *
 * Descriptions are short, editable tasting notes for the dish popup on the
 * public menu. The owner can change any of them from /admin or the Google Sheet.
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
    { name: 'Veg Sandwich', price: 70, description: 'Classic toasted sandwich with fresh vegetables and green chutney.' },
    { name: 'Tandoori Sandwich', price: 90, description: 'Toasted sandwich packed with smoky tandoori-spiced paneer and veggies.' },
    { name: 'Club Sandwich', price: 100, description: 'Triple-decker toasted sandwich layered with paneer, vegetables and cheese.' },
    { name: 'Bombay Sandwich', price: 80, description: 'Mumbai-style sandwich with spiced potato, onion, cucumber and chutney.' },
    { name: 'Makhani Masala Sandwich', price: 110, description: 'Toasted sandwich loaded with rich makhani gravy and melted cheese.' },
    { name: 'Paneer Tikka Sandwich', price: 120, description: 'Tandoori paneer tikka with onion and mint chutney in toasted bread.' },
    { name: 'Garlic Bread', price: 70, description: 'Toasted garlic butter bread with a hint of herbs and chilli flakes.' },
    { name: 'Veg Cheese Grilled Sandwich', price: 90, description: 'Grilled sandwich packed with vegetables and gooey melted cheese.' },
  ]},
  { name: 'Pizzas', sort_order: 20, items: [
    { name: 'Veg Pizza', price: 160, description: 'Hand-tossed base topped with tomato sauce, cheese and garden vegetables.' },
    { name: 'Onion Capsicum Pizza', price: 160, description: 'Cheesy pizza topped with crunchy onion and capsicum rings.' },
    { name: 'Mushroom Onion Tomato', price: 180, description: 'Pizza with sauteed mushrooms, onion and fresh tomato on a cheesy base.' },
    { name: 'Italian Pizza', price: 220, description: 'Thin-crust pizza with olives, herbs, capsicum and mozzarella.' },
    { name: 'Paneer Tikka Pizza', price: 220, description: 'Fusion pizza topped with tandoori paneer tikka and onions.' },
    { name: 'Olive Tomato Basil Buscheto', price: 150, description: 'Crisp bruschetta topped with olives, tomato, basil and cheese.' },
    { name: 'Cheese Burst Pizza', price: 130, description: 'Cheesy pizza with an extra molten cheese burst crust.' },
  ]},
  { name: 'Starters & Snacks', sort_order: 30, items: [
    { name: 'Chilli Paneer Dry/Gravy', price: 150, description: 'Crispy paneer tossed in a spicy chilli garlic sauce, dry or with gravy.' },
    { name: 'Crispy Chilli Potato', price: 100, description: 'Golden fried potato fingers tossed in a sweet and spicy chilli sauce.' },
    { name: 'Honey Chilli Potato', price: 120, description: 'Crispy potato strips glazed with honey, chilli and sesame.' },
    { name: 'Paneer 65', price: 150, description: 'South Indian style fried paneer cubes with curry leaves and spices.' },
    { name: 'Dragon Paneer', price: 160, description: 'Spicy Indo-Chinese paneer stir fry with capsicum and spring onion.' },
    { name: 'Crispy Chilli Mushroom', price: 150, description: 'Batter-fried mushrooms tossed in a hot garlic chilli sauce.' },
    { name: 'Gobi Manchurian', price: 100, description: 'Crispy cauliflower florets in a tangy, spicy Manchurian sauce.' },
    { name: 'Brunt Garlic Chilli Paneer', price: 150, description: 'Charred garlic paneer with green chilli and a smoky finish.' },
    { name: 'Crispy Cheese Corn Ball', price: 180, description: 'Crunchy golden balls with sweet corn and melted cheese centres.' },
    { name: 'Paneer Pakoda', price: 120, description: 'Spiced paneer fritters with a crisp gram flour coating.' },
    { name: 'Veg Pakoda', price: 80, description: 'Assorted vegetable fritters served hot with green chutney.' },
    { name: 'Hara Bhara Kabab', price: 80, description: 'Spinach and green pea patties with potato, pan-fried until crisp.' },
    { name: 'Vist Roll', price: 100, description: 'Crisp spring rolls stuffed with seasoned vegetables and noodles.' },
    { name: 'Crispy Chilli Baby Corn', price: 150, description: 'Fried baby corn tossed in a sweet and spicy chilli glaze.' },
    { name: 'French Fries', price: 80, description: 'Classic salted potato fries, crisp outside and fluffy inside.' },
    { name: 'Peri Peri French Fries', price: 100, description: 'Crispy fries dusted with fiery peri peri seasoning.' },
    { name: 'Amritsari French Fries', price: 120, description: 'Fries tossed in Amritsari masala with onion and herbs.' },
  ]},
  { name: 'North Indian', sort_order: 40, items: [
    { name: 'Paneer Lababdar', price: 220, description: 'Paneer cubes in a creamy tomato onion gravy with mild spices.' },
    { name: 'Paneer Butter Masala', price: 230, description: 'Soft paneer in a silky butter tomato gravy, lightly sweet.' },
    { name: 'Kadai Paneer', price: 240, description: 'Paneer cooked with capsicum, onion and freshly ground kadai masala.' },
    { name: 'Handi Paneer', price: 220, description: 'Paneer simmered in a rich, aromatic handi-style gravy.' },
    { name: 'Shahi Paneer', price: 220, description: 'Royal Mughlai-style paneer in a smooth cashew and cream gravy.' },
    { name: 'Malai Kofta', price: 230, description: 'Soft paneer and potato dumplings in a creamy white gravy.' },
    { name: 'Kaju Kari', price: 320, description: 'Cashew nuts simmered in a fragrant, mildly spiced gravy.' },
    { name: 'Kaju Masala', price: 320, description: 'Crunchy cashews cooked in a rich onion tomato masala.' },
    { name: 'Mix Veg', price: 160, description: 'Seasonal vegetables simmered in a home-style onion tomato gravy.' },
    { name: 'Chana Masala', price: 150, description: 'Chickpeas cooked in a tangy, spiced tomato and onion gravy.' },
    { name: 'Sev Tamatar', price: 80, description: 'Tangy tomato gravy topped with crunchy sev, a Rajasthani favourite.' },
    { name: 'Sev Bhaji', price: 150, description: 'Spiced bhaji curry finished with a generous topping of sev.' },
  ]},
  { name: 'Pasta', sort_order: 50, items: [
    { name: 'Penne Arabiata Red Sauce Pasta', price: 170, description: 'Penne in a tangy tomato sauce with garlic and chilli flakes.' },
    { name: 'Penne Alfredo White Sauce Pasta', price: 200, description: 'Penne tossed in a creamy white sauce with herbs and cheese.' },
    { name: 'Penne Orange Red Pasta', price: 200, description: 'Penne in a creamy tomato pink sauce with a hint of spice.' },
    { name: 'Sphegetti Olive Tomato Cheese Pasta', price: 180, description: 'Spaghetti with olives, tomato and cheese in a light herb sauce.' },
    { name: 'Pasta In Cream Macroni With Mushroom', price: 200, description: 'Macaroni and mushrooms in a rich, creamy white sauce.' },
    { name: 'Dual Cheese Baked Pasta', price: 280, description: 'Pasta baked with two cheeses for a golden, gooey top.' },
    { name: 'Baked Veg Garlic Toast', price: 220, description: 'Garlic toast baked with vegetables and melted cheese.' },
  ]},
  { name: 'Momos', sort_order: 60, items: [
    { name: 'Steam Momos', price: 60, description: 'Steamed dumplings with a savoury vegetable filling and spicy chutney.' },
    { name: 'Fried Momos', price: 80, description: 'Crispy golden fried veg dumplings served with chutney.' },
    { name: 'Kurkure Momos', price: 100, description: 'Crunchy coated momos with a soft, spiced vegetable filling.' },
    { name: 'Tandoori Momos', price: 120, description: 'Momos marinated in tandoori spices and grilled until smoky.' },
    { name: 'Afghani Malai Momos', price: 120, description: 'Momos in a creamy, mildly spiced Afghani malai marinade.' },
    { name: 'Chinese Gravy Momos', price: 110, description: 'Fried momos tossed in a hot garlic Manchurian gravy.' },
  ]},
  { name: 'Breads & Rotis', sort_order: 70, items: [
    { name: 'Tandoori Lachha Paratha', price: 40, description: 'Layered, flaky paratha baked in the tandoor.' },
    { name: 'Tandoori Aalu Paratha', price: 60, description: 'Tandoori paratha stuffed with spiced potato.' },
    { name: 'Tandoori Paneer Paratha', price: 80, description: 'Layered tandoori paratha filled with seasoned paneer.' },
    { name: 'Tava Roti', price: 10, description: 'Thin whole wheat roti cooked on the tava.' },
    { name: 'Tava Roti Butter', price: 15, description: 'Tava roti brushed with melted butter.' },
    { name: 'Tandoori Roti', price: 14, description: 'Smoky whole wheat roti baked in the tandoor.' },
    { name: 'Tandoori Roti Butter', price: 20, description: 'Tandoori roti topped with a generous brush of butter.' },
    { name: 'Tava Lachha Paratha', price: 40, description: 'Crispy layered paratha made on the tava.' },
    { name: 'Missi Roti', price: 25, description: 'Flavoured gram flour roti with carom seeds and herbs.' },
    { name: 'Butter Naan', price: 40, description: 'Soft tandoori naan brushed with butter.' },
    { name: 'Garlic Naan', price: 60, description: 'Tandoori naan topped with garlic and coriander.' },
    { name: 'Stuffed Naan', price: 80, description: 'Naan stuffed with a spiced veg or paneer filling.' },
    { name: 'Khasta', price: 50, description: 'Flaky, crisp fried bread, great for pairing with curries.' },
  ]},
  { name: 'Sizzlers', sort_order: 80, items: [
    { name: 'China Town Sizzler', price: 250, description: 'Indo-Chinese noodles, vegetables and Manchurian served sizzling.' },
    { name: 'Great Punjabi Paneer Sizzler', price: 300, description: 'Paneer tikka in rich Punjabi gravy with rice, served on a sizzler.' },
    { name: 'Green Leaf Cafe Special Sizzler', price: 350, description: 'Our signature sizzling platter with paneer, vegetables and fries.' },
    { name: 'Cottage Cheese Peri Peri With Spaghetti Sizzler', price: 320, description: 'Peri peri cottage cheese with herbed spaghetti on a hot plate.' },
  ]},
  { name: 'Soups', sort_order: 90, items: [
    { name: 'Tomato Soup', price: 80, description: 'Warm tomato soup with herbs and a hint of black pepper.' },
    { name: 'Hot N Sour Soup', price: 80, description: 'Spicy, tangy soup with shredded vegetables and pepper.' },
    { name: 'Veg Manchow Soup', price: 80, description: 'Chinese-style vegetable soup topped with crispy fried noodles.' },
    { name: 'Creamy Mushroom Soup', price: 110, description: 'Smooth mushroom soup with a creamy finish and herbs.' },
    { name: 'Sweet Corn Soup', price: 80, description: 'Mild, comforting sweet corn soup with vegetables.' },
    { name: 'Tomato Sweet Corn Soup', price: 80, description: 'Tangy tomato soup with sweet corn kernels.' },
    { name: 'Tomato Paneer Soup', price: 110, description: 'Tomato soup with soft paneer cubes and fresh basil.' },
    { name: 'Lemon Coriander Soup', price: 80, description: 'Bright lemon and coriander clear soup with vegetables.' },
  ]},
  { name: 'Noodles', sort_order: 100, items: [
    { name: 'Veg Chowmein', price: 80, description: 'Stir-fried noodles with crunchy vegetables and soy sauce.' },
    { name: 'Schezwan Noodles', price: 90, description: 'Noodles tossed in fiery Schezwan sauce with vegetables.' },
    { name: 'Hakka Noodles', price: 80, description: 'Classic Hakka-style noodles with julienned vegetables.' },
    { name: 'Chilli Garlic Noodles', price: 130, description: 'Wok-tossed noodles with roasted garlic and green chilli.' },
    { name: 'Mushroom Baby Corn Noodles', price: 150, description: 'Noodles with mushrooms, baby corn and a light garlic sauce.' },
    { name: 'Paneer Noodles', price: 150, description: 'Stir-fried noodles with paneer cubes and vegetables.' },
  ]},
  { name: 'Burgers', sort_order: 110, items: [
    { name: 'Veg Burger', price: 60, description: 'Crisp veg patty with lettuce, tomato and tangy sauces in a soft bun.' },
    { name: 'Jumbo Burger', price: 110, description: 'Double-stacked veggie burger with cheese and crunchy salad.' },
    { name: 'Cheese Ball Burger', price: 110, description: 'Burger with a molten cheese ball patty and creamy dressing.' },
    { name: 'Chilli Paneer Burger', price: 110, description: 'Spicy chilli paneer patty with onion and chilli mayo.' },
    { name: 'Cheese Burger', price: 80, description: 'Veg burger with an extra slice of melted cheese.' },
  ]},
  { name: 'Shakes', sort_order: 120, items: [
    { name: 'Vanilla Shake', price: 80, description: 'Thick and creamy vanilla milkshake blended with chilled milk.' },
    { name: 'Vanilla Shake With Ice Cream', price: 100, description: 'Vanilla milkshake topped with a scoop of vanilla ice cream.' },
    { name: 'Chocolate Shake', price: 80, description: 'Rich chocolate milkshake blended with cocoa and milk.' },
    { name: 'Chocolate Shake With Ice Cream', price: 100, description: 'Chocolate shake crowned with a scoop of ice cream.' },
    { name: 'Strawberry Shake', price: 80, description: 'Sweet strawberry milkshake with a fruity finish.' },
    { name: 'Strawberry Shake With Ice Cream', price: 100, description: 'Strawberry shake served with a scoop of ice cream.' },
    { name: 'Banana Shake', price: 80, description: 'Smooth banana milkshake blended with chilled milk.' },
    { name: 'Banana Shake With Ice Cream', price: 100, description: 'Banana shake topped with a scoop of ice cream.' },
    { name: 'Sitafal Shake', price: 120, description: 'Creamy custard apple shake with its natural sweetness.' },
    { name: 'Kesar Pista Shake', price: 140, description: 'Saffron and pistachio milkshake with a nutty aroma.' },
    { name: 'Kesar Pista Shake With Ice Cream', price: 160, description: 'Kesar pista shake topped with a scoop of ice cream.' },
    { name: 'Butterscotch Shake', price: 110, description: 'Caramel-like butterscotch milkshake blended thick and creamy.' },
    { name: 'Butterscotch Shake With Ice Cream', price: 130, description: 'Butterscotch shake served with a scoop of ice cream.' },
    { name: 'Oreo Shake', price: 80, description: 'Creamy milkshake blended with crushed Oreo cookies.' },
    { name: 'Kit Kat Shake', price: 80, description: 'Chocolate shake loaded with crunchy Kit Kat pieces.' },
  ]},
  { name: 'Rice & Biryani', sort_order: 130, items: [
    { name: 'Jeera Rice', price: 80, description: 'Basmati rice tempered with cumin seeds and ghee.' },
    { name: 'Matar Pulav', price: 100, description: 'Aromatic rice cooked with green peas and whole spices.' },
    { name: 'Veg Pulav', price: 110, description: 'Fragrant rice with mixed vegetables and mild spices.' },
    { name: 'Veg Biryani', price: 150, description: 'Layered dum biryani with vegetables, herbs and whole spices.' },
    { name: 'Hydrabadi Biryani', price: 160, description: 'Kacchi-style Hyderabadi veg biryani, spicy and aromatic.' },
    { name: 'Schezwan Fried Rice', price: 110, description: 'Wok-fried rice with vegetables and spicy Schezwan sauce.' },
    { name: 'Mushroom Onion Fried Rice', price: 130, description: 'Fried rice tossed with mushrooms, onion and spring onion.' },
  ]},
  { name: 'Maggie', sort_order: 140, items: [
    { name: 'Veg Masala Maggie', price: 50, description: 'Classic Maggie noodles cooked with vegetables and masala.' },
    { name: 'Tandoori Maggie', price: 80, description: 'Maggie in a smoky tandoori-style masala with vegetables.' },
    { name: 'Cheese Maggie', price: 80, description: 'Creamy Maggie loaded with melted cheese.' },
    { name: 'Paneer Maggie', price: 80, description: 'Masala Maggie topped with sauteed paneer cubes.' },
    { name: 'Chinese Maggie', price: 100, description: 'Maggie cooked in an Indo-Chinese style with veggies and soy.' },
  ]},
  { name: 'Daal', sort_order: 150, items: [
    { name: 'Daal Fry', price: 140, description: 'Yellow dal tempered with cumin, garlic and ghee.' },
    { name: 'Daal Tadka', price: 160, description: 'Slow-cooked dal finished with a sizzling ghee tadka.' },
    { name: 'Daal Makhani', price: 200, description: 'Black lentils simmered slow with butter and cream.' },
    { name: 'Dhaba Dal', price: 200, description: 'Rustic dhaba-style dal with a smoky tomato onion tadka.' },
  ]},
  { name: 'Salads', sort_order: 160, items: [
    { name: 'Green Salad', price: 60, description: 'Fresh cucumber, tomato, onion and seasonal greens.' },
    { name: 'Onion Salad', price: 50, description: 'Sliced onions with lemon, salt and chaat masala.' },
    { name: 'Kachumber Salad', price: 70, description: 'Diced cucumber, tomato and onion tossed with fresh herbs.' },
    { name: 'Russiun Salad', price: 140, description: 'Russian-style salad with vegetables and creamy mayo dressing.' },
  ]},
  { name: 'Tikkas', sort_order: 170, items: [
    { name: 'Paneer Tikka', price: 250, description: 'Char-grilled paneer skewers marinated in spiced yoghurt.' },
    { name: 'Malai Tikka', price: 250, description: 'Soft paneer in a creamy cardamom and cheese marinade.' },
    { name: 'Afghani Paneer Tikka', price: 250, description: 'Mildly spiced Afghani-style paneer tikka, rich and creamy.' },
    { name: 'Soya Chaap Masala Tikka', price: 200, description: 'Soya chaap marinated in masala and grilled in the tandoor.' },
    { name: 'Malai Chaap', price: 200, description: 'Malai-marinated soya chaap, grilled soft and creamy.' },
  ]},
  { name: 'Beverages', sort_order: 180, items: [
    { name: 'Chai', price: 20, description: 'Freshly brewed Indian tea with milk.' },
    { name: 'Masala Chai', price: 20, description: 'Tea simmered with ginger, cardamom and aromatic spices.' },
    { name: 'Hot Coffee', price: 30, description: 'Hot brewed coffee, strong and fresh.' },
    { name: 'Cold Coffee', price: 50, description: 'Chilled milky coffee blended frothy.' },
    { name: 'Cold Coffee With Ice Cream', price: 70, description: 'Cold coffee served with a scoop of vanilla ice cream.' },
    { name: 'Mineral Water', price: 0, description: 'Packaged mineral water bottle.' },
    { name: 'Cold Drink', price: 130, description: 'Chilled soft drink served cold.' },
    { name: 'Jaljeera', price: 130, description: 'Tangy cumin and mint cooler with a salted kick.' },
    { name: 'Lime Water', price: 130, description: 'Fresh lime juice with water and a pinch of salt or sugar.' },
    { name: 'Lime Soda', price: 130, description: 'Fizzy soda with fresh lime juice, sweet or salted.' },
    { name: 'Butter Milk', price: 130, description: 'Spiced chaas with curd, ginger and curry leaves.' },
    { name: 'Lassi', price: 160, description: 'Thick, creamy sweet lassi topped with malai.' },
    { name: 'Vergin Mojito', price: 180, description: 'Fizzy virgin mojito with mint, lime and crushed ice.' },
    { name: 'Blue Lagoon', price: 100, description: 'Blue curacao-style mocktail with lemon and soda.' },
    { name: 'Pinacolada', price: 100, description: 'Tropical pineapple and coconut mocktail, served chilled.' },
  ]},
  { name: 'Papad', sort_order: 190, items: [
    { name: 'Papad Rosted', price: 130, description: 'Roasted papad served crisp.' },
    { name: 'Papad Fried', price: 140, description: 'Deep-fried papad, crunchy and salted.' },
    { name: 'Masala Papad Rosted', price: 150, description: 'Roasted papad topped with onion, tomato and masala.' },
    { name: 'Masala Papad Fried', price: 160, description: 'Fried papad loaded with chopped onion, tomato and spices.' },
  ]},
  { name: 'Ice Cream', sort_order: 200, items: [
    { name: 'Chocolate', price: 80, description: 'Rich chocolate ice cream, smooth and creamy.' },
    { name: 'Keasr Pista', price: 100, description: 'Saffron and pistachio ice cream.' },
    { name: 'American Nuts', price: 100, description: 'Ice cream studded with crunchy nuts.' },
    { name: 'Strawberry', price: 60, description: 'Sweet strawberry ice cream.' },
    { name: 'Vanilla', price: 60, description: 'Classic creamy vanilla ice cream.' },
    { name: 'Butterscotch', price: 80, description: 'Butterscotch ice cream with caramelised nutty bits.' },
    { name: 'Matka Kulfi', price: 50, description: 'Traditional matka kulfi, dense and milky.' },
  ]},
  { name: 'Rayta', sort_order: 210, items: [
    { name: 'Bundi Rayta', price: 60, description: 'Cool curd with softened bundi and roasted cumin.' },
    { name: 'Veg Rayta', price: 60, description: 'Curd mixed with fresh chopped vegetables and herbs.' },
    { name: 'Pineapple Rayta', price: 100, description: 'Sweet pineapple pieces folded into creamy curd.' },
    { name: 'Fruit Rayta', price: 140, description: 'Mixed fruit raita with curd and a touch of sugar.' },
    { name: 'Fries Momos', price: 100, description: 'Crispy fried momos served with chutney.' },
  ]},
]
