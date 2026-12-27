import type { Slot, Source } from "./types"

function source(slot: Slot, body: string): Source {
  return { slot, file: slot + ".csv", bytes: new TextEncoder().encode(body) }
}

export function demo(): readonly Source[] {
  const menu = "dish_id,dish_name,contains,may_contain\n"
  return [
    source("recipes", `dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis
A01,Rice,I1,Rice,DEMO-1,NONE,NONE,YES,NONE,NONE,NONE
A02,Toast,I1,Bread,DEMO-2,wheat,sesame,YES,NONE,NONE,NONE
A03,Soup,I1,Stock,DEMO-3,celery,NONE,YES,NONE,NONE,NONE
A04,Salad,I1,Dressing,DEMO-4,mustard,,NO,NONE,NONE,NONE
A05,Peas,I1,Peas,DEMO-5,NONE,NONE,YES,NONE,NONE,NONE
A06,Pudding,I1,Mix,DEMO-6,eggs|milk,NONE,YES,NONE,NONE,NONE
B07,Butter Beans,I1,Butter,DEMO-7,milk,NONE,YES,NONE,NONE,NONE
B07,Butter Beans,I2,Beans,DEMO-8,NONE,NONE,YES,NONE,NONE,NONE`),
    source("website", menu + `A01,Rice,NONE,NONE
B07,Butter Beans,milk,NONE
A02,Toast,wheat,NONE
A03,Soup,NONE,celery
A04,Salad,mustard,NONE
A05,Peas,NONE,fish
A06,Pudding,eggs|milk,NONE`),
    source("delivery", menu + `A01,Rice,NONE,NONE
A02,Toast,wheat|sesame,NONE
A03,Soup,celery,NONE
B07,Butter Beans,NONE,NONE
A04,Salad,mustard,NONE
A05,Peas,fish,NONE
A06,Pudding,eggs|milk,NONE`)
  ]
}
