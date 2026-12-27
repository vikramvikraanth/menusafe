# Sample files

Choose one folder. In MenuSafe, select its recipes.csv under **Recipes**, website.csv under **Website menu** and delivery.csv under **Delivery menu**. Select **Compare files**. Use **Replace files** between sets.

Each menu starts with 130 comparisons (five dishes × 26 UK allergen tokens). The tables list every difference and review. All other comparisons match.

## 1-all-matching

Brindle Corner Café. Both menus include the warnings. Chicken, lemon and rice has no declared allergens. The apple chutney has exactly 10 mg/kg of sulphites, below the UK declaration cutoff of more than 10.

| Menu | Differences | To review | Matching |
| --- | ---: | ---: | ---: |
| Website | 0 | 0 | 130 |
| Delivery | 0 | 0 | 130 |

No differences or reviews.

## 2-differences

Copper Kite Kitchen. The pickled onions have 10.1 mg/kg of sulphites. Each row marked **Checks needed** requires supplier and kitchen confirmation.

| Menu | Differences | To review | Matching |
| --- | ---: | ---: | ---: |
| Website | 4 | 0 | 126 |
| Delivery | 3 | 0 | 127 |

| Dish | Menu | Allergen | Menu says | Recipe says | Status |
| --- | --- | --- | --- | --- | --- |
| Paneer wrap | Website | milk | Not declared | Contains | Omission |
| Chilli noodles | Website | soybeans | May contain | Contains | Understated presence |
| Pea samosa | Website | peanuts | Not declared | May contain | Missing precaution |
| Mango lassi | Website | eggs | Contains | Not declared | Possible over-declaration (Checks needed) |
| Chilli noodles | Delivery | sesame | Contains | May contain | Overstated presence (Checks needed) |
| Mango lassi | Delivery | almond | May contain | Not declared | Unsupported precaution (Checks needed) |
| Pickled onions | Delivery | sulphites | Not declared | Contains | Omission |

Open the website milk omission for Paneer wrap. Enter the alias **DemoOwner** and reason **Paneer lists milk**, then approve. In the downloaded website.csv, only **C2** (line 2, contains) changes from `wheat` to `wheat|milk`.

## 3-missing-information

Little Reed Chippy. Fish fingers have a blank precaution field. Chicken pie has a NO assessment. The website lacks Egg sandwich and delivery lists Cheese chips twice. Each review blocks approval for all 26 tokens on that dish and menu. The delivery egg omission remains editable.

| Menu | Differences | To review | Matching |
| --- | ---: | ---: | ---: |
| Website | 0 | 3 | 52 |
| Delivery | 1 | 3 | 51 |

| Dish | Menu | Allergen | Menu says | Recipe says | Status |
| --- | --- | --- | --- | --- | --- |
| Fish fingers | Website | All 26 | Contains fish, otherwise Not declared | Unknown | Needs review |
| Fish fingers | Delivery | All 26 | Contains fish, otherwise Not declared | Unknown | Needs review |
| Chicken pie | Website | All 26 | Contains wheat, otherwise Not declared | Unknown | Needs review |
| Chicken pie | Delivery | All 26 | Contains wheat, otherwise Not declared | Unknown | Needs review |
| Cheese chips | Delivery | All 26 | Unknown | Contains milk, otherwise Not declared | Needs review |
| Egg sandwich | Website | All 26 | Unknown | Contains eggs and wheat, otherwise Not declared | Needs review |
| Egg sandwich | Delivery | eggs | Not declared | Contains | Omission |
