(() => {
 'use strict';
 const api=window.ShopEasyStudio;
 if(!api||!window.ShopEasyPublicStore)return;
 const s=api.safe;
 const card=(icon,title,desc,route)=>'<a class="se-business-card se-business-link" href="#/'+s(route)+'">'+
  '<span class="se-business-icon" aria-hidden="true">'+icon+'</span><span><strong>'+s(title)+'</strong><small>'+s(desc)+'</small></span><i aria-hidden="true">›</i></a>';
 function view(){
  const founder=api.state.publicFounder===true;
  const heading=api.referenceCompactHeading('ბიზნესის ინსტრუმენტები','profile');
  if(!api.state.localUserId)return '<main class="screen has-nav se-business-page">'+heading+
   '<section class="se-business-card"><h2>შედი ანგარიშში</h2><p>ინსტრუმენტები მხოლოდ ანგარიშის შესაბამისი უფლებებით იხსნება.</p><a class="btn btn-purple" href="#/login">შესვლა</a></section></main>';
  return '<main class="screen has-nav se-business-page">'+heading+
   '<header class="se-business-hero"><span>ShopEasy</span><h2>შეკვეთები და ბიზნესი</h2><p>შეკვეთები, საბითუმო მოთხოვნები და ბიზნესის მართვა ერთ სივრცეში.</p></header>'+
   '<section class="se-business-section" aria-label="ჩემი ანგარიში"><h2>ჩემი ანგარიში</h2><div class="se-business-grid">'+
   card('◆','კორპორაციული შესყიდვები','კომპანიის სივრცე და საბითუმო მოთხოვნები','business-b2b')+
   card('✦','მაღაზიის ქულები და კრედიტი','შესყიდვის 1% ქულებად და მაღაზიის კრედიტი','store-rewards')+
   card('◆','კუპონის შემოწმება','კოდის შემოწმება და წინასწარი ფასი','business-rewards')+
   card('✦','მაღაზიის აქციების მართვა','ქულების პროგრამა, კრედიტი და კამპანიები','seller-store-rewards')+
   card('▣','სატესტო შეკვეთები','ქვითრები, მიწოდება და თანხის დაბრუნება','demo-orders')+
   card('₾','დამოუკიდებელი გადახდის ტესტი','ცალკე სატესტო სივრცე, რეალური ფულის გარეშე','demo-payment')+
   card('₾','შეკვეთის ფინანსური ჩანაწერები','შენი შეკვეთების გადახდისა და დაბრუნების სტატუსები','business-finance')+
   card('↗','გამყიდველის ანგარიშგება','მხოლოდ საკუთარი მაღაზიის ჩანაწერები','seller-business-finance')+
   '</div></section>'+
   (founder?'<section class="se-business-section" aria-label="დამფუძნებლის მართვა"><h2>დამფუძნებლის მართვა</h2><div class="se-business-grid">'+
   card('₾','სატესტო შეკვეთების მართვა','სიმულირებული გადახდები, თანხის დაბრუნება და ანგარიშგება','demo-admin-orders')+
   card('▣','ლოგისტიკა','საწყობები, კურიერები და მიწოდების ტარიფები','business-logistics')+
   card('◉','ანალიტიკა','შეკვეთებისა და კამპანიების რეალური ჩანაწერები','business-reporting')+
   card('✦','კუპონების და ჯილდოების მართვა','კუპონები და სარეკლამო კრედიტი','admin-business-rewards')+
   card('₾','ფინანსური ჩანაწერები','ხელით დადასტურებული გადახდები და დაბრუნებები','admin-business-finance')+
   card('▤','კამპანიები და კოლექციები','ბანერებთან მიბმული შეთავაზებების მართვა','admin-promotions')+'</div></section>':'')+
   '<p class="se-business-note">ეს სივრცე თანხას არ ჩამოჭრის და არ რიცხავს. სატესტო შეკვეთები და ბალანსები ცალკეა; ძველი შეკვეთები მიმოწერაში რჩება.</p></main>';
 }
 api.views['business-tools']=view;
})();
