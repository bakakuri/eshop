/* E-Shop mobile — UI language switch (ka / en / ru).
   Whole-word dictionary applied to rendered text, placeholders and aria-labels. Product / catalogue data stays as stored. */
(function () {
  'use strict';
  const D = {
    // navigation
    'მთავარი': ['Home', 'Главная'], 'კატეგორიები': ['Categories', 'Категории'], 'რჩეულები': ['Wishlist', 'Избранное'], 'კალათა': ['Cart', 'Корзина'], 'პროფილი': ['Profile', 'Профиль'],
    'დაფა': ['Dashboard', 'Панель'], 'შეკვეთები': ['Orders', 'Заказы'], 'პროდუქტები': ['Products', 'Товары'], 'საწყობი': ['Inventory', 'Склад'], 'მენიუ': ['Menu', 'Меню'], 'ფინანსები': ['Finance', 'Финансы'], 'კომპანია': ['Company', 'Компания'], 'კატალოგი': ['Catalog', 'Каталог'],
    // generic actions
    'უკან': ['Back', 'Назад'], 'ძებნა': ['Search', 'Поиск'], 'შეტყობინებები': ['Notifications', 'Уведомления'], 'დახურვა': ['Close', 'Закрыть'], 'გაუქმება': ['Cancel', 'Отмена'], 'დიახ': ['Yes', 'Да'], 'წაშლა': ['Delete', 'Удалить'], 'შენახვა': ['Save', 'Сохранить'],
    'გამოყენება': ['Apply', 'Применить'], 'გასუფთავება': ['Clear', 'Очистить'], 'ყველა': ['All', 'Все'], 'ნახვა': ['View', 'Смотреть'], 'დაბრუნება': ['Undo', 'Вернуть'], 'გაგზავნა': ['Send', 'Отправить'], 'შეცვლა': ['Change', 'Изменить'], 'რედაქტირება': ['Edit', 'Редактировать'],
    'გამოქვეყნება': ['Publish', 'Опубликовать'], 'დაყენება': ['Install', 'Установить'], 'გაზიარება': ['Share', 'Поделиться'], 'კოპირება': ['Copy', 'Копировать'], 'დეტალები': ['Details', 'Детали'], 'გასვლა': ['Log out', 'Выйти'], 'შესვლა': ['Log in', 'Войти'], 'რეგისტრაცია': ['Sign up', 'Регистрация'],
    'შეცდომა': ['Error', 'Ошибка'], 'ახლდება...': ['Refreshing...', 'Обновление...'], 'მთავარზე': ['To home', 'На главную'], 'ყველა პროდუქტი': ['All products', 'Все товары'],
    // welcome / auth
    'დაიწყე შოპინგი': ['Start shopping', 'Начать покупки'], 'თქვენი საყვარელი': ['Your favourite', 'Ваш любимый'], 'ონლაინ მაღაზია': ['online store', 'интернет-магазин'], 'სწრაფი მიწოდება': ['Fast delivery', 'Быстрая доставка'], 'უსაფრთხო გადახდა': ['Secure payment', 'Безопасная оплата'], 'ორიგინალი პროდუქტები': ['Original products', 'Оригинальные товары'],
    'კეთილი იყოს შენი დაბრუნება': ['Welcome back', 'С возвращением'], 'ელ. ფოსტა ან ტელეფონი': ['Email or phone', 'Эл. почта или телефон'], 'ელ. ფოსტა': ['Email', 'Эл. почта'], 'ტელეფონი': ['Phone', 'Телефон'], 'პაროლი': ['Password', 'Пароль'], 'დამახსოვრება': ['Remember me', 'Запомнить'], 'პაროლი დაგავიწყდათ?': ['Forgot password?', 'Забыли пароль?'],
    'დემო შესვლა': ['Demo login', 'Демо-вход'], 'ან შედით': ['or sign in with', 'или войдите через'], 'არ გაქვთ ანგარიში?': ["Don't have an account?", 'Нет аккаунта?'], 'უკვე გაქვთ ანგარიში?': ['Already have an account?', 'Уже есть аккаунт?'], 'მოგესალმებით': ['Welcome', 'Добро пожаловать'], 'სახელი და გვარი': ['Full name', 'Имя и фамилия'], 'გაიმეორეთ პაროლი': ['Repeat password', 'Повторите пароль'], 'ვეთანხმები': ['I agree to', 'Я согласен с'], 'პირობებს': ['the terms', 'условиями'],
    'შეავსეთ ეს ველი': ['Fill in this field', 'Заполните это поле'], 'შეიყვანეთ სწორი ელ. ფოსტა': ['Enter a valid email', 'Введите корректный адрес'], 'არასწორი ფორმატი': ['Invalid format', 'Неверный формат'], 'პაროლები არ ემთხვევა': ["Passwords don't match", 'Пароли не совпадают'],
    // home / catalogue
    'რას ეძებთ?': ['What are you looking for?', 'Что вы ищете?'], 'აქციები': ['Deals', 'Акции'], 'ახალი': ['New', 'Новое'], 'ტოპები': ['Top picks', 'Топ'], 'კოლექციები': ['Collections', 'Коллекции'], 'გამორჩეული პროდუქტები': ['Featured products', 'Рекомендуемые товары'], 'დღის შეთავაზება': ['Deal of the day', 'Предложение дня'], 'პოპულარული ბრენდები': ['Popular brands', 'Популярные бренды'],
    'ბრენდები': ['Brands', 'Бренды'], 'ბრენდი': ['Brand', 'Бренд'], 'ფასდაკლებული': ['On sale', 'Со скидкой'], 'ფასდაკლება': ['Discount', 'Скидка'], 'უფასო მიწოდება': ['Free delivery', 'Бесплатная доставка'], 'ბოლოს ნანახი': ['Recently viewed', 'Недавно просмотренные'], 'ახალი კოლექცია': ['New collection', 'Новая коллекция'], 'აღმოაჩინე': ['Discover', 'Открыть'],
    'ქვეკატეგორიები': ['Subcategories', 'Подкатегории'], 'პოპულარული პროდუქტები': ['Popular products', 'Популярные товары'], 'პოპულარული ძიებები': ['Popular searches', 'Популярные запросы'], 'ბოლო ძიებები': ['Recent searches', 'Недавние запросы'], 'ისტორია ცარიელია': ['History is empty', 'История пуста'], 'ხმოვანი ძებნა': ['Voice search', 'Голосовой поиск'], 'გისმენთ...': ['Listening...', 'Слушаю...'], 'სკანერი': ['Scanner', 'Сканер'], 'კოდის სკანერი': ['Code scanner', 'Сканер кодов'],
    'ვერაფერი მოიძებნა. სცადეთ სხვა სიტყვა.': ['Nothing found. Try another word.', 'Ничего не найдено. Попробуйте другое слово.'], 'ძიების შედეგები': ['Search results', 'Результаты поиска'], 'ფილტრი': ['Filter', 'Фильтр'], 'შედარება': ['Compare', 'Сравнение'], 'დალაგება': ['Sort', 'Сортировка'], 'ნაპოვნია': ['Found', 'Найдено'], 'პროდუქტი': ['product', 'товар'],
    'რელევანტური': ['Relevant', 'По релевантности'], 'ფასი: დაბლიდან მაღლა': ['Price: low to high', 'Цена: по возрастанию'], 'ფასი: მაღლიდან დაბლა': ['Price: high to low', 'Цена: по убыванию'], 'რეიტინგი': ['Rating', 'Рейтинг'], 'პოპულარობა': ['Popularity', 'Популярность'], 'ფასი: მინ.': ['Price: min', 'Цена: от'], 'ფასი: მაქს.': ['Price: max', 'Цена: до'], 'მინიმალური რეიტინგი': ['Minimum rating', 'Минимальный рейтинг'], 'მხოლოდ ფასდაკლებული': ['On sale only', 'Только со скидкой'],
    'პროდუქტი ვერ მოიძებნა': ['No products found', 'Товары не найдены'], 'სცადეთ სხვა სიტყვა ან შეცვალეთ ფილტრები.': ['Try another word or change the filters.', 'Попробуйте другое слово или измените фильтры.'], 'ყველა ბრენდი': ['All brands', 'Все бренды'],
    // product
    'კალათაში': ['Add to cart', 'В корзину'], 'კალათაში დამატება': ['Add to cart', 'В корзину'], 'დაემატა კალათაში ✓': ['Added to cart ✓', 'Добавлено в корзину ✓'], 'დაემატა რჩეულებში': ['Added to wishlist', 'Добавлено в избранное'], 'წაიშალა რჩეულებიდან': ['Removed from wishlist', 'Удалено из избранного'], 'მარაგშია': ['In stock', 'В наличии'], 'ამოიწურა': ['Out of stock', 'Нет в наличии'], 'ფერი': ['Colour', 'Цвет'], 'რაოდენობა': ['Quantity', 'Количество'],
    'აღწერა': ['Description', 'Описание'], 'მახასიათებლები': ['Specifications', 'Характеристики'], 'შეფასებები': ['Reviews', 'Отзывы'], 'მსგავსი პროდუქტები': ['Similar products', 'Похожие товары'], 'ყველა შეფასება': ['All reviews', 'Все отзывы'], 'შეფასების დაწერა': ['Write a review', 'Написать отзыв'], 'დღიანი დაბრუნება': ['-day returns', ' дней на возврат'], 'თვიანი გარანტია': ['-month warranty', ' мес. гарантии'], 'ბმული დაკოპირდა ✓': ['Link copied ✓', 'Ссылка скопирована ✓'],
    // cart & checkout
    'ჩემი კალათა': ['My cart', 'Моя корзина'], 'კალათა ცარიელია': ['Your cart is empty', 'Корзина пуста'], 'დაამატეთ თქვენთვის სასურველი პროდუქტი.': ['Add a product you like.', 'Добавьте понравившийся товар.'], 'პროდუქტების ნახვა': ['Browse products', 'Смотреть товары'], 'ჯამი': ['Subtotal', 'Итого'], 'მიწოდება': ['Delivery', 'Доставка'], 'უფასო': ['Free', 'Бесплатно'], 'სულ გადასახდელი': ['Total to pay', 'Всего к оплате'], 'შეკვეთის გაფორმება': ['Checkout', 'Оформление заказа'],
    'პროდუქტი წაიშალა': ['Item removed', 'Товар удалён'], 'პრომო-კოდი': ['Promo code', 'Промокод'], 'მისამართი': ['Address', 'Адрес'], 'მიწოდების მეთოდი': ['Delivery method', 'Способ доставки'], 'გადახდის მეთოდი': ['Payment method', 'Способ оплаты'], 'შეკვეთის დადასტურება': ['Place order', 'Подтвердить заказ'], 'შეკვეთა მიღებულია!': ['Order received!', 'Заказ принят!'], 'მიწოდების თვალყური': ['Track delivery', 'Отследить доставку'], 'მთავარზე დაბრუნება': ['Back to home', 'На главную'],
    'ნაღდი ანგარიშსწორება': ['Cash payment', 'Оплата наличными'], 'გადახდა კურიერთან': ['Pay the courier', 'Оплата курьеру'], 'ახალი მისამართის დამატება': ['Add new address', 'Добавить адрес'], 'მისამართის დამატება': ['Add address', 'Добавить адрес'],
    // orders
    'ჩემი შეკვეთები': ['My orders', 'Мои заказы'], 'მიმდინარე': ['Active', 'Текущие'], 'დასრულებული': ['Completed', 'Завершённые'], 'გაუქმებული': ['Cancelled', 'Отменённые'], 'მუშავდება': ['Processing', 'В обработке'], 'იფუთება': ['Packing', 'Упаковывается'], 'გზაშია': ['On the way', 'В пути'], 'მიწოდებულია': ['Delivered', 'Доставлен'], 'შეკვეთის დეტალები': ['Order details', 'Детали заказа'],
    'ინვოისის ჩამოტვირთვა': ['Download invoice', 'Скачать счёт'], 'შეკვეთის გაუქმება': ['Cancel order', 'Отменить заказ'], 'დაბრუნების მოთხოვნა': ['Return request', 'Запрос на возврат'], 'შეკვეთები არ მოიძებნა': ['No orders found', 'Заказы не найдены'], 'შოპინგი': ['Shop', 'В магазин'], 'მოლოდინში': ['Pending', 'Ожидает'],
    // wishlist, compare, reviews, support
    'ჩემი რჩეულები': ['My wishlist', 'Моё избранное'], 'რჩეულები ცარიელია': ['Wishlist is empty', 'Избранное пусто'], 'დააჭირეთ გულს ნებისმიერ პროდუქტზე.': ['Tap the heart on any product.', 'Нажмите на сердце у любого товара.'], 'ჩემი სიები': ['My lists', 'Мои списки'], 'საჩუქრის იდეები': ['Gift ideas', 'Идеи подарков'], 'შედარება ცარიელია': ['Comparison is empty', 'Сравнение пусто'],
    'დახმარების ცენტრი': ['Help centre', 'Центр помощи'], 'მხარდაჭერა': ['Support', 'Поддержка'], 'ონლაინ ჩატი': ['Live chat', 'Онлайн-чат'], 'როგორ შეგვიძლია დაგეხმაროთ?': ['How can we help?', 'Чем мы можем помочь?'], 'დაწერეთ შეტყობინება...': ['Write a message...', 'Напишите сообщение...'], 'წაკითხულად მონიშვნა': ['Mark as read', 'Отметить прочитанным'], 'შეტყობინებები არ არის': ['No notifications', 'Нет уведомлений'], 'ყველა წაკითხულია': ['All read', 'Всё прочитано'],
    'ლოიალობის პროგრამა': ['Loyalty programme', 'Программа лояльности'], 'ქულა': ['points', 'баллов'], 'ქულები': ['Points', 'Баллы'], 'ქულების გაცვლა': ['Redeem points', 'Обменять баллы'], 'თქვენი უპირატესობები': ['Your benefits', 'Ваши преимущества'], 'შემდეგი დონე': ['Next level', 'Следующий уровень'],
    // profile
    'სტუმრის ანგარიში': ['Guest account', 'Гостевой аккаунт'], 'შედით ყველა ფუნქციის გამოსაყენებლად': ['Log in to use all features', 'Войдите, чтобы пользоваться всеми функциями'], 'ანგარიშში შესვლა': ['Log in to account', 'Войти в аккаунт'], 'პირადი მონაცემები': ['Personal data', 'Личные данные'], 'მისამართები': ['Addresses', 'Адреса'], 'გადახდის მეთოდები': ['Payment methods', 'Способы оплаты'], 'სასაჩუქრე ბარათები': ['Gift cards', 'Подарочные карты'], 'დაბრუნებები': ['Returns', 'Возвраты'],
    'შეტყობინებების პარამეტრები': ['Notification settings', 'Настройки уведомлений'], 'მიწოდება და გატანა': ['Delivery & pickup', 'Доставка и самовывоз'], 'იურიდიული ინფორმაცია': ['Legal information', 'Юридическая информация'], 'გარეგნობა': ['Appearance', 'Оформление'], 'ავტო': ['Auto', 'Авто'], 'ნათელი': ['Light', 'Светлая'], 'მუქი': ['Dark', 'Тёмная'], 'ენა': ['Language', 'Язык'],
    'სამუშაო სივრცეები': ['Workspaces', 'Рабочие пространства'], 'ადმინ პანელი': ['Admin panel', 'Панель администратора'], 'სელერ ცენტრი': ['Seller centre', 'Центр продавца'], 'B2B / კორპორატიული': ['B2B / Corporate', 'B2B / Корпоративный'], 'კორპორატიული': ['Corporate', 'Корпоративный'],
    'პროფილის რედაქტირება': ['Edit profile', 'Редактировать профиль'], 'სახელი': ['First name', 'Имя'], 'გვარი': ['Last name', 'Фамилия'], 'დაბადების თარიღი': ['Date of birth', 'Дата рождения'], 'ცვლილებების შენახვა': ['Save changes', 'Сохранить изменения'], 'ფოტოს შეცვლა': ['Change photo', 'Сменить фото'], 'პროფილი განახლდა': ['Profile updated', 'Профиль обновлён'],
    'მისამართი შენახულია': ['Address saved', 'Адрес сохранён'], 'ახალი მისამართი': ['New address', 'Новый адрес'], 'ბარათის დამატება': ['Add card', 'Добавить карту'], 'ბარათი დაემატა': ['Card added', 'Карта добавлена'], 'ბარათის ნომერი': ['Card number', 'Номер карты'], 'ძირითადი': ['Default', 'Основной'],
    // misc UI
    'ოფლაინ რეჟიმი — ზოგიერთი ფუნქცია მიუწვდომელია': ['Offline mode — some features are unavailable', 'Офлайн-режим — часть функций недоступна'], 'დააყენეთ E-Shop': ['Install E-Shop', 'Установите E-Shop'], 'სწრაფი წვდომა და ოფლაინ რეჟიმი': ['Quick access and offline mode', 'Быстрый доступ и офлайн-режим'], 'აპის დაყენება': ['Install app', 'Установка приложения'],
    'ორჯერ დააჭირეთ გასადიდებლად': ['Double-tap to zoom', 'Дважды нажмите для увеличения'], 'ისტორია გასუფთავდა': ['History cleared', 'История очищена'], 'პროდუქტი ამ კოდით ვერ მოიძებნა': ['No product with this code', 'Товар с таким кодом не найден'],
    'ჩვენება': ['Show', 'Показать'], 'ფოტო განახლდა': ['Photo updated', 'Фото обновлено'], 'ბრენდის ძებნა...': ['Search brands...', 'Поиск брендов...'], 'მოძებნე კატეგორია ან პროდუქტი': ['Search a category or product', 'Найдите категорию или товар'],
    'გადაადგილება': ['Move', 'Переместить'], 'ჯამი (': ['Subtotal (', 'Итого ('],
    'ჩემი პროფილი': ['My profile', 'Мой профиль'], 'უსაფრთხოება': ['Security', 'Безопасность'], 'დეტალურად': ['Details', 'Подробнее'], 'მდე': ['up to', 'до'], 'მაგ.': ['e.g.', 'напр.'], 'უფასოა!': ['is free!', 'бесплатна!'], 'დაგჭირდებათ კიდევ': ['Add', 'Добавьте ещё'], 'უფასო მიწოდებისთვის': ['more for free delivery', 'для бесплатной доставки'], 'ახალი სეზონი': ['New season', 'Новый сезон'], 'სპეციალური შეთავაზება': ['Special offer', 'Специальное предложение'], 'იყიდე': ['Buy', 'Купить'], 'დღის ტოპ შეთავაზებები': ['Top deals of the day', 'Лучшие предложения дня'], 'მხოლოდ დღეს': ['Today only', 'Только сегодня'], 'მაღალი ფასდაკლება': ['Big discount', 'Большая скидка'],
    'აირჩიეთ სურათი': ['Choose an image', 'Выберите изображение'], 'ფოტოს დამატება': ['Add photo', 'Добавить фото'], 'გმადლობთ შეფასებისთვის!': ['Thanks for your review!', 'Спасибо за отзыв!'], 'გამარჯობა!': ['Hello!', 'Здравствуйте!'], 'დაბრუნების სტატუსი': ['Return status', 'Статус возврата'], 'დაბრუნების მიზეზი': ['Return reason', 'Причина возврата'], 'ახალი შეტყობინებები აქ გამოჩნდება.': ['New notifications will appear here.', 'Здесь появятся новые уведомления.'], 'ბარათი': ['Card', 'Карта'], 'შენახული ბარათები': ['Saved cards', 'Сохранённые карты'], 'მიმღები': ['Recipient', 'Получатель'], 'ქალაქი': ['City', 'Город'], 'ინდექსი': ['Postal code', 'Индекс'],
    'ზომა': ['Size', 'Размер'], 'აირჩიეთ ზომა': ['Choose a size', 'Выберите размер'], 'დარჩა': ['left:', 'осталось:'], 'ხშირად ყიდულობენ ერთად': ['Frequently bought together', 'Часто покупают вместе'], 'ყველას დამატება': ['Add all', 'Добавить всё'], 'სულ': ['Total', 'Всего'], 'ფერი:': ['Colour:', 'Цвет:'], 'ზომა:': ['Size:', 'Размер:'],
    'მოგვიანებით': ['Save for later', 'Отложить'], 'შენახული მოგვიანებისთვის': ['Saved for later', 'Отложено на потом'], 'გადავიდა „მოგვიანებით“ სიაში': ['Moved to “Saved for later”', 'Перенесено в «Отложено»'], 'დაზოგეთ': ['Save', 'Сэкономьте'], 'კალათაში ': ['To cart', 'В корзину'],
    'ახალი ბარათი': ['New card', 'Новая карта'], 'მფლობელი': ['Cardholder', 'Владелец'], 'ვადა': ['Expiry', 'Срок'], 'ბარათის ნომერი არასწორია': ['Invalid card number', 'Неверный номер карты'], 'ვადა არასწორია ან გასულია (MM/YY)': ['Invalid or expired date (MM/YY)', 'Неверный или истёкший срок (ММ/ГГ)'], 'ახალი ბარათის დამატება': ['Add a new card', 'Добавить новую карту'],
    'შემატყობინეთ ფასის დაკლებისას': ['Notify me on price drop', 'Уведомить о снижении цены'], 'შემატყობინეთ მარაგში დაბრუნებისას': ['Notify me when back in stock', 'Уведомить о наличии'], 'შენთვის რეკომენდებული': ['Recommended for you', 'Рекомендуем вам'],
    'რუკა': ['Map', 'Карта'], 'რუკაზე ნახვა': ['View on map', 'Показать на карте'], 'კურიერი ახლოსაა': ['Courier is nearby', 'Курьер рядом'], 'ამანათი მზადდება / გზაშია': ['Parcel preparing / on its way', 'Посылка готовится / в пути'], 'მიწოდებულია ': ['Delivered', 'Доставлено'], 'შეფასების დაწერა ': ['Write a review', 'Написать отзыв'], 'ფოტოები (მაქს. 3)': ['Photos (max 3)', 'Фото (макс. 3)'], 'დამატება': ['Add', 'Добавить'],
    'ყველა დრო': ['All time', 'Всё время'], '7 დღე': ['7 days', '7 дней'], '30 დღე': ['30 days', '30 дней'], '90 დღე': ['90 days', '90 дней'], 'არჩევა': ['Select', 'Выбрать'], 'არჩეულია': ['Selected', 'Выбрано'], 'სტატუსის შეცვლა': ['Change status', 'Изменить статус'], 'ჯერ აირჩიეთ ჩანაწერები': ['Select records first', 'Сначала выберите записи'],
    'მთავარი პანელი': ['Dashboard', 'Главная панель'], 'ანალიტიკა და რეპორტები': ['Analytics & reports', 'Аналитика и отчёты'], 'მომხმარებლები / CRM': ['Customers / CRM', 'Клиенты / CRM'], 'გაყიდვები ': ['Sales', 'Продажи'], 'გაყიდვების დინამიკა': ['Sales trend', 'Динамика продаж'], 'საუკეთესო პროდუქტები': ['Top products', 'Лучшие товары'], 'სწრაფი მოქმედებები': ['Quick actions', 'Быстрые действия'], 'დაბალი მარაგი': ['Low stock', 'Низкий остаток'],
    'შეკვეთების სტატუსი': ['Order status', 'Статусы заказов'], 'მიწოდებული ': ['Delivered', 'Доставлено'], 'გაუქმებული ': ['Cancelled', 'Отменено'], 'შეკვეთის გზა': ['Order funnel', 'Воронка заказов'], 'შემოსავალი — 30 დღე': ['Revenue — 30 days', 'Доход — 30 дней'], 'საშ. ჩეკი': ['Avg. order', 'Средний чек'], 'გაუქმება': ['Cancellations', 'Отмены'], 'რისკის ქვეშ': ['At risk', 'Под риском'], 'აქტიური': ['Active', 'Активные'], 'აქტიური (30დ)': ['Active (30d)', 'Активные (30д)'],
    'დღის სრული მიმოხილვა': ['Daily overview', 'Обзор дня'], 'ანალიტიკური ცენტრი': ['Analytics centre', 'Аналитический центр'], 'კლიენტთა ურთიერთობა (CRM)': ['Customer relations (CRM)', 'Работа с клиентами (CRM)'], 'მაღაზიის მდგომარეობა ერთ ეკრანზე': ['Store status on one screen', 'Состояние магазина на одном экране'],
    // admin / seller common
    'მარაგი': ['Stock', 'Остаток'], 'ფასი': ['Price', 'Цена'], 'სტატუსი': ['Status', 'Статус'], 'ანალიტიკა': ['Analytics', 'Аналитика'], 'მომხმარებლები': ['Customers', 'Клиенты'], 'შემოსავალი': ['Revenue', 'Доход'], 'გაყიდვები': ['Sales', 'Продажи'], 'ახალი პროდუქტი': ['New product', 'Новый товар'], 'ექსპორტი': ['Export', 'Экспорт'], 'არჩევა': ['Select', 'Выбрать'],
  };
  // plural-ish helpers used in templates ("... 3 პროდუქტი")
  const LANGS = { ka: 'ქართული', en: 'English', ru: 'Русский' };
  const keys = Object.keys(D).sort((a, b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(keys.map(k => `(?<![ა-ჰ])${esc(k.trim())}(?![ა-ჰ])`).join('|'), 'g');
  const lookup = {}; keys.forEach(k => { lookup[k.trim()] = D[k]; });
  let lang = 'ka'; try { lang = localStorage.getItem('lang') || 'ka'; } catch (e) { /* ignore */ }
  const idx = () => (lang === 'en' ? 0 : 1);
  const tr = s => (lang === 'ka' || !/[ა-ჰ]/.test(s)) ? s : s.replace(rx, m => (lookup[m] ? lookup[m][idx()] : m));
  E.lang = () => lang; E.t = tr; E.LANGS = LANGS;
  E.setLang = l => { lang = l; try { localStorage.setItem('lang', l); } catch (e) { /* ignore */ } document.documentElement.lang = l; E.render(); E.refreshNav && E.refreshNav(); };
  E.act('setLang', el => { E.setLang(el.dataset.k); });

  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const walk = root => {
    if (lang === 'ka' || !root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (/[ა-ჰ]/.test(n.nodeValue) && !n.parentElement.closest('script,style,[data-notr]')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; });
    if (root.querySelectorAll) root.querySelectorAll(ATTRS.map(a => `[${a}]`).join(',')).forEach(el => ATTRS.forEach(a => { const v = el.getAttribute(a); if (v && /[ა-ჰ]/.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }));
  };
  let busy = false;
  const mo = new MutationObserver(ms => {
    if (lang === 'ka' || busy) return; busy = true;
    ms.forEach(m => { m.addedNodes.forEach(n => { if (n.nodeType === 1) walk(n); else if (n.nodeType === 3 && n.parentElement) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; } }); });
    busy = false;
  });
  mo.observe(document.getElementById('app'), { childList: true, subtree: true });
  E.hooks = E.hooks || []; E.hooks.push(() => walk(document.getElementById('app')));
  document.documentElement.lang = lang;

  // toast + confirm strings pass through the same dictionary
  const rawToast = E.toast; E.toast = (m, t, o) => rawToast(tr(String(m)), t, o && o.label ? { ...o, label: tr(o.label) } : o);

  // language picker row in the profile (injected after the appearance control)
  E.hooks.push(path => {
    if (path !== '/profile') return; const seg = document.querySelector('.theme-seg'); if (!seg || document.querySelector('.lang-seg')) return;
    const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'ენა';
    const d = document.createElement('div'); d.className = 'theme-seg lang-seg'; d.dataset.notr = '1';
    d.innerHTML = Object.entries(LANGS).map(([k, l]) => `<button class="${k === lang ? 'on' : ''}" data-act="setLang" data-k="${k}">${l}</button>`).join('');
    seg.after(h, d); walk(h);
  });
})();
