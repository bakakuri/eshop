(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe;
 const card=(icon,title,desc,route)=>'<a class="se-business-card se-business-link" href="#/'+s(route)+'">'+
  '<span class="se-business-icon" aria-hidden="true">'+icon+'</span><span><strong>'+s(title)+'</strong><small>'+s(desc)+'</small></span><i aria-hidden="true">›</i></a>';
 function view(){
  const founder=api.state.publicFounder===true;
  const stripeOrdersOnly=window.ShopEasyStripeOrdersOnly===true||window.ShopEasyStripeSandbox===true;
  const heading=api.referenceCompactHeading('ბიზნესის ინსტრუმენტები','profile');
  if(!api.state.localUserId)return '<main class="screen has-nav se-business-page">'+heading+
   '<section class="se-business-card"><h2>შედი ანგარიშში</h2><p>ინსტრუმენტები მხოლოდ ანგარიშის შესაბამისი უფლებებით იხსნება.</p><a class="btn btn-purple" href="#/login">შესვლა</a></section></main>';
  return '<main class="screen has-nav se-business-page">'+heading+
   '<header class="se-business-hero"><span>ShopEasy</span><h2>შეკვეთები და ბიზნესი</h2><p>შეკვეთები, საბითუმო მოთხოვნები და ბიზნესის მართვა ერთ სივრცეში.</p></header>'+
   '<section class="se-business-section" aria-label="ჩემი ანგარიში"><h2>ჩემი ანგარიში</h2><div class="se-business-grid">'+
   card('◆','კორპორაციული შესყიდვები','კომპანიის სივრცე და საბითუმო მოთხოვნები','business-b2b')+
   (stripeOrdersOnly?card('✦','ქულები და მაღაზიის კრედიტი','ახალი შეკვეთების ქულები და თითოეული მაღაზიის კრედიტი','stripe-store-rewards')+
    card('✦','მაღაზიის კუპონები და კრედიტი','კუპონის და სარეკლამო კრედიტის მართვა','seller-stripe-store-rewards'):
    card('✦','მაღაზიის ქულები და კრედიტი','შესყიდვის 1% ქულებად და მაღაზიის კრედიტი','store-rewards')+
    card('◆','კუპონის შემოწმება','კოდის შემოწმება და წინასწარი ფასი','business-rewards')+
    card('✦','მაღაზიის აქციების მართვა','ქულების პროგრამა, კრედიტი და კამპანიები','seller-store-rewards'))+
   card('▣','ჩემი შეკვეთები','შეკვეთების სტატუსი, მიწოდება და დაბრუნება','orders')+
   (stripeOrdersOnly?card('₾','ჩემი ონლაინ გადახდები','Stripe-ის დადასტურებული გადახდები და დაბრუნებები','stripe-finance')+
   card('↗','მაღაზიის ონლაინ ფინანსები','საკუთარი მაღაზიის გადახდები და ჩასარიცხად გამოთვლილი თანხა','seller-stripe-finance'):'')+
   card('₾',stripeOrdersOnly?'ძველი გადახდის ჩანაწერები':'შეკვეთის ფინანსური ჩანაწერები',stripeOrdersOnly?'ონლაინ გადახდისა და დაბრუნების სტატუსები იხილე თავად შეკვეთაში.':'შენი შეკვეთების გადახდისა და დაბრუნების სტატუსები','business-finance')+
   card('↗',stripeOrdersOnly?'მაღაზიის ძველი ფინანსური ჩანაწერები':'გამყიდველის ანგარიშგება','მხოლოდ საკუთარი მაღაზიის ჩანაწერები','seller-business-finance')+
   '</div></section>'+
   (founder?'<section class="se-business-section" aria-label="დამფუძნებლის მართვა"><h2>დამფუძნებლის მართვა</h2><div class="se-business-grid">'+
   card('₾',stripeOrdersOnly?'ონლაინ შეკვეთების მართვა':'შეკვეთების მართვა',stripeOrdersOnly?'გადახდის, მიწოდების, დაბრუნებისა და დავის სტატუსები':'შეკვეთები, დავები და ანგარიშგება','demo-admin-orders')+
   (stripeOrdersOnly?card('▤','შეკვეთების სამუშაო რიგი','განსახილველი დაბრუნებები, დავები და შეფერხებები','demo-order-queue'):'')+
   card('▣','ლოგისტიკა','საწყობები, კურიერები და მიწოდების ტარიფები','business-logistics')+
   card('◉','ანალიტიკა',stripeOrdersOnly?'კამპანიები და წინა სისტემის შეკვეთების ჩანაწერები':'შეკვეთებისა და კამპანიების რეალური ჩანაწერები','business-reporting')+
   card('✦',stripeOrdersOnly?'ძველი აქციები და კრედიტი':'კუპონების და ჯილდოების მართვა',stripeOrdersOnly?'ეს პარამეტრები ახალ გადახდაში არ გამოიყენება.':'კუპონები და სარეკლამო კრედიტი','admin-business-rewards')+
   (stripeOrdersOnly?card('₾','Stripe-ის ფინანსური ანგარიში','დადასტურებული გადახდები, დაბრუნებები და გამყიდველების წილი','admin-stripe-finance'):'')+
   card('₾',stripeOrdersOnly?'ძველი ფინანსური ჩანაწერები':'ფინანსური ჩანაწერები','ხელით დადასტურებული გადახდები და დაბრუნებები','admin-business-finance')+
   card('▤','კამპანიები და კოლექციები','ბანერებთან მიბმული შეთავაზებების მართვა','admin-promotions')+'</div></section>':'')+
   '<p class="se-business-note">'+(stripeOrdersOnly?(window.ShopEasyStripeSandbox===true?'Stripe Checkout-ის სატესტო რეჟიმში თანხა არ ჩამოიჭრება.':'საბარათე გადახდა ჯერ არ არის ჩართული.')+' ძველი ფინანსური ჩანაწერები ცალკე ინახება.':'ეს სივრცე თანხას არ ჩამოჭრის და არ რიცხავს. ადგილობრივი ჩანაწერები საბანკო ოპერაციები არ არის; ძველი შეკვეთები მიმოწერაში რჩება.')+'</p></main>';
 }
 api.views['business-tools']=view;
})();
