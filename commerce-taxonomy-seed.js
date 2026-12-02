/* Curated Georgian marketplace taxonomy. Extensible seed, not a claim to enumerate every sellable item. */
(() => {
 'use strict';
 const roots=[
  ['kitchen','სამზარეულო და სუფრა','categories/v38/kitchen.png'],
  ['appliances','საყოფაცხოვრებო ტექნიკა','categories/v38/appliances.png'],
  ['automotive','ავტომობილები და მოტოტექნიკა','categories/v38/automotive.png'],
  ['health','ჯანმრთელობა და მოვლა','categories/v38/health.png'],
  ['baby','ჩვილის მოვლა','categories/v38/baby.png'],
  ['pets','შინაური ცხოველები','categories/v38/pets.png'],
  ['jewelry','სამკაულები და საათები','categories/v38/jewelry.png'],
  ['books','წიგნები და მედია','categories/v38/books.png'],
  ['gaming','ვიდეოთამაშები და კონსოლები','categories/v38/gaming.png'],
  ['office','ოფისი და საკანცელარიო','categories/v38/office.png'],
  ['school','სკოლა და სასწავლო ნივთები','categories/v38/school.png'],
  ['garden','ბაღი და მებაღეობა','categories/v38/garden.png'],
  ['outdoor','ტურიზმი და კემპინგი','categories/v38/outdoor.png'],
  ['travel','მოგზაურობა და ბარგი','categories/v38/travel.png'],
  ['music','მუსიკა და ინსტრუმენტები','categories/v38/music.png'],
  ['art','ხელოვნება და ხელსაქმე','categories/v38/art.png'],
  ['hobbies','ჰობი და კოლექციონირება','categories/v38/hobbies.png'],
  ['gifts','საჩუქრები და ყვავილები','categories/v38/gifts.png'],
  ['party','დღესასწაული და წვეულება','categories/v38/party.png'],
  ['household','საყოფაცხოვრებო ნივთები','categories/v38/household.png'],
  ['textiles','ტექსტილი და თეთრეული','categories/v38/textiles.png'],
  ['security','უსაფრთხოება და დაცვა','categories/v38/security.png'],
  ['industry','პროფესიული და სამრეწველო','categories/v38/industry.png'],
  ['construction','მშენებლობა და რემონტი','categories/v38/construction.png'],
  ['smart-home','ჭკვიანი სახლი','categories/v38/smart-home.png'],
  ['photo-video','ფოტო და ვიდეო','categories/v38/photo-video.png'],
  ['wellness','დასვენება და ველნესი','categories/v38/wellness.png'],
  ['crafts','საკვები ცხოველებისა და ფერმისთვის','categories/v38/crafts.png'],
  ['seasonal','სეზონური პროდუქცია','categories/v38/seasonal.png'],
  ['bicycles','ველოსიპედები და ტრანსპორტი','categories/v38/bicycles.png'],
  ['eyewear','ოპტიკა და სათვალეები','categories/v38/eyewear.png']
 ].map(([id,title,image])=>({id,title,image}));
 window.ShopEasyTreeSeed={version:4,roots,nodes:[]};
})();
