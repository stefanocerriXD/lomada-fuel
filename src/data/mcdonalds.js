// McDonald's de Argentina y de Brasil, con la información nutricional que publica cada país en su sitio
// (mcdonalds.com.ar/menu y mcdonalds.com.br/cardapio). Las recetas cambian según el país, así que van por separado.
// Argentina publica el peso de cada producto: se carga como cualquier alimento y se puede pasar a gramos.
// Brasil publica los valores por unidad, sin el peso: se cuenta por unidades (media, una, dos).
// Formato: [nombre, país, categoría, peso g, kcal, proteínas, carbohidratos, grasas, saturadas, fibra, azúcares totales, azúcar agregado]
// FILAS-INICIO
const FILAS = [
  ["Agua sin gas (500ml)", "AR", "bebidas", null, 0, 0, 0, 0, 0, 0, 0, 0],
  ["Coca Cola Chica", "AR", "bebidas", 420, 185, 0, 46, 0, 0, 0, null, null],
  ["Coca Cola Mediana", "AR", "bebidas", 612, 269, 0, 67, 0, 0, 0, null, null],
  ["Coca Cola Grande", "AR", "bebidas", 816, 359, 0, 90, 0, 0, 0, null, null],
  ["Coca Cola Light Chica", "AR", "bebidas", null, 0, 0, 0, 0, 0, 0, null, null],
  ["Coca Cola Light Grande", "AR", "bebidas", 816, 2, 0, 0, 0, 0, 0, null, null],
  ["Coca Cola Zero Chica", "AR", "bebidas", null, 0, 0, 0, 0, 0, 0, null, null],
  ["Coca Cola Zero Mediana", "AR", "bebidas", 612, 1, 0, 0, 0, 0, 0, null, null],
  ["Coca Cola Zero Grande", "AR", "bebidas", 816, 2, 0, 0, 0, 0, 0, null, null],
  ["Fanta Chica", "AR", "bebidas", 522, 185, 0, 46, 0, 0, 0, null, null],
  ["Fanta Mediana", "AR", "bebidas", 735, 246, 0, 61, 0, 0, 0, null, null],
  ["Fanta Grande", "AR", "bebidas", 1050, 369, 0, 92, 0, 0, 0, null, null],
  ["Sprite Zero Chica", "AR", "bebidas", null, 0, 0, 0, 0, 0, 0, null, null],
  ["Sprite Zero Mediana", "AR", "bebidas", null, 0, 0, 0, 0, 0, 0, null, null],
  ["Sprite Zero Grande", "AR", "bebidas", null, 0, 0, 0, 0, 0, 0, null, null],
  ["Ensalada Caesar con Pollo Grillé", "AR", "ensaladas", 417.4, 730, 67, 22.44, 41.67, null, null, null, null],
  ["Ensalada Caesar con Pollo Crispy", "AR", "ensaladas", 432, 818, 62.4, 32.7, 49, null, null, null, null],
  ["Ensalada Deli Guacamole con Pollo Crispy", "AR", "ensaladas", 616, 688, 45, 88, 35.8, null, null, null, null],
  ["Ensalada Deli Guacamole con Pollo Grillé", "AR", "ensaladas", 601, 600, 49.9, 77.8, 28.4, null, null, null, null],
  ["Ensalada Deli Guacamole Veggie", "AR", "ensaladas", 546, 579, 30.8, 76.2, 35.3, null, null, null, null],
  ["Hamburguesa", "AR", "hamburguesas", 96.53, 243, 12, 30, 4, 3.61, 2.38, null, null],
  ["Hamburguesa con Queso", "AR", "hamburguesas", 111, 289, 14, 32, 14, 5.95, 2.38, null, null],
  ["McFiesta", "AR", "hamburguesas", 144, 289, 12, 29, 13, null, null, null, null],
  ["Doble Carne Doble Queso", "AR", "hamburguesas", 156, 430, 24, 33, 24, null, null, null, null],
  ["Triple Hamburguesa con Queso", "AR", "hamburguesas", 177, 512, 31, 30, 32, null, null, null, null],
  ["Big Mac", "AR", "hamburguesas", 214, 505, 26, 44, 26, 10.33, 0.56, null, null],
  ["Cuarto de Libra con Queso", "AR", "hamburguesas", 189, 520, 28, 36, 29, 14.15, 3.08, null, null],
  ["McNífica", "AR", "hamburguesas", 256, 513, 27, 37, 28, 12.2, 4.8, null, null],
  ["Doble Cuarto de Libra con Queso", "AR", "hamburguesas", 270, 771, 49, 36, 47, 23.17, 0.14, null, null],
  ["Hamburguesa (Cajita Feliz)", "AR", "hamburguesas", 81, 227.84, 10.9, 24.7, 9.55, 3.91, 2.26, 4, null],
  ["McFiesta Jr. (Cajita Feliz)", "AR", "hamburguesas", 112, 211.77, 10.2, 22.15, 9.12, 3.8, 2.63, 3.91, null],
  ["Grand Tasty Doble", "AR", "hamburguesas", 444, 1146, 58, 52, 78, null, null, null, null],
  ["Grand Tasty Triple", "AR", "hamburguesas", 576, 1567, 107, 56, 101, null, null, null, null],
  ["Grand Doble McBacon", "AR", "hamburguesas", 360, 1000, 65, 55, 58, null, null, null, null],
  ["Grand Triple McBacon", "AR", "hamburguesas", 456, 1300, 88, 56, 81, null, null, null, null],
  ["Grand Tasty Turbo Bacon Triple", "AR", "hamburguesas", 480, 1266, 84, 55, 79, null, null, null, null],
  ["Bacon Cheddar McMelt", "AR", "hamburguesas", 391.5, 1091.9, 49.4, 90, 55.3, null, null, null, null],
  ["Agua Frutada Power Day", "AR", "mccafe", null, 82.5, 0.21, 20.3, 0.01, null, null, null, null],
  ["Papas Grandes", "AR", "papas-y-complementos", 116, 339, 5, 38, 19, 2.32, 4.64, null, null],
  ["Papas Medianas", "AR", "papas-y-complementos", 100, 292, 4, 33, 16, 2, 2.52, null, null],
  ["Papas pequeñas", "AR", "papas-y-complementos", 63, 184, 3, 21, 10, 1.26, 2.52, null, null],
  ["Papas pequeña", "AR", "papas-y-complementos", 31, 91, 1.2, 10, 5, 0.6, 1.24, 0, 0],
  ["Side Salad", "AR", "papas-y-complementos", 91, 17, 1, 2, 0, 0.02, 1.72, null, null],
  ["Papas con cheddar y bacon", "AR", "papas-y-complementos", 244, 746, 25, 56, 47, null, null, null, null],
  ["Papas con tasty y bacon", "AR", "papas-y-complementos", 243, 780, 23, 56, 51, null, null, null, null],
  ["Papas con tasty", "AR", "papas-y-complementos", 183, 570, 7, 53, 37, null, null, null, null],
  ["Papas con cheddar", "AR", "papas-y-complementos", 184, 536, 8, 53, 25, null, null, null, null],
  ["Pileta de Cheddar", "AR", "papas-y-complementos", 120, 343.9, 7.99, 4.8, 32.4, null, 0, 0, 0],
  ["Cono de Vainilla", "AR", "postres", 101, 175, 5, 29, 4, 2.72, 0.02, null, null],
  ["Cono Combinado", "AR", "postres", 101, 184, 5, 31, 4, 2.42, 0.02, null, null],
  ["Cono de Dulce de Leche", "AR", "postres", 101, 193, 5, 33, 4, 2.12, 0.02, null, null],
  ["Cono Kit Kat", "AR", "postres", 70, 233.7, 3.9, 32.5, 9.9, 5.65, 0.69, null, null],
  ["McFlurry Oreo", "AR", "postres", 204, 424, 9, 67, 13, 8.06, 0.67, null, null],
  ["McFlurry Kit Kat", "AR", "postres", 204, 455, 9, 65, 18, 11.76, 0.56, null, null],
  ["Sundae de Frutilla", "AR", "postres", 146, 222, 5, 40, 5, 3.2, null, null, null],
  ["Sundae de Dulce de Leche", "AR", "postres", 146, 257, 6, 43, 6, 4.38, null, null, null],
  ["Sundae de Chocolate", "AR", "postres", 146, 264, 6, 42, 8, 6.2, null, null, null],
  ["Puré de frutas", "AR", "postres", 90, 54.9, 0, 13.5, 0, 0, 1.62, 9.9, 0],
  ["McPollo", "AR", "sandwiches-de-pollo", 190, 353, 13, 41, 15, null, null, null, null],
  ["McCrispy Chicken Deluxe", "AR", "sandwiches-de-pollo", 301.4, 422.9, 31.2, 47.2, 12.3, null, null, null, null],
  ["McCrispy Chicken Cheddar & Bacon", "AR", "sandwiches-de-pollo", 322, 573, 37, 49, 26, null, null, null, null],
  ["McNuggets 4 unidades", "AR", "sandwiches-de-pollo", 64, 128, 10.6, 12, 4.29, null, 0.71, 0.32, 0.32],
  ["McNuggets 6 unidades", "AR", "sandwiches-de-pollo", 96, 238, 14, 17, 12, 2.28, 2.7, null, null],
  ["McNuggets 10 unidades", "AR", "sandwiches-de-pollo", 160, 397, 24, 29, 22, 3.8, 4.5, null, null],
  ["McNuggets 20 unidades", "AR", "sandwiches-de-pollo", 320, 794, 48, 58, 38, 7.6, 9, null, null],
  ["Piscininha Maionese Verde", "BR", "acompanhamentos", null, 972, 2, 3, 107, 18, 0, 2.1, 2],
  ["Salada Mix Crispy Chicken", "BR", "acompanhamentos", null, 423, 30, 24, 23, 5, 4.5, 8, 3],
  ["Salada Mix Crispy Beef", "BR", "acompanhamentos", null, 368, 28, 3, 23, null, null, 3, 0],
  ["McFritas Cheddar Bacon", "BR", "acompanhamentos", null, 431, 9, 38, 26, 7.8, 4.2, 2.4, 0],
  ["McFritas Grande", "BR", "acompanhamentos", null, 422, 6.9, 50, 22, 3.4, 5.8, 0, 0],
  ["McFritas Média", "BR", "acompanhamentos", null, 295, 4.8, 35, 15, 2.4, 4.1, 0, 0],
  ["Batata P", "BR", "acompanhamentos", null, 171, 2, 25, 7, 2, 2, 0, 0],
  ["Chicken McNuggets 4 unidades", "BR", "acompanhamentos", 64, 155, 9, 10, 8.6, 2, 0.77, 0.45, 0.04],
  ["Side Salad", "BR", "acompanhamentos", null, 10, 1, 1, 0, 0, 1, null, null],
  ["Mostarda", "BR", "acompanhamentos", null, 3.8, 0.32, 0.08, 0.25, 0.01, null, 0.08, 0],
  ["Ketchup", "BR", "acompanhamentos", null, 8.3, 0.11, 2, 0.01, 0, 0.15, 1.5, 1.2],
  ["Chicken McNuggets 6 unidades", "BR", "acompanhamentos", null, 232, 14, 16, 13, 3, 1.2, 0.67, 0.06],
  ["Chicken McNuggets 10 unidades", "BR", "acompanhamentos", null, 387, 24, 26, 21, 5, 1.9, 1.1, 0.1],
  ["Chicken McNuggets 15 unidades", "BR", "acompanhamentos", null, 581, 34, 39, 32, 7.4, 2.9, 1.7, 0.2],
  ["Tomatinho", "BR", "acompanhamentos", 54, 11, 0.54, 1.6, 0.27, 0.11, 0.86, 1.6, 0],
  ["Molho Agridoce", "BR", "acompanhamentos", null, 44, 0.2, 11, 0.03, 0, 0.34, 8.6, 7],
  ["Molho Caipira", "BR", "acompanhamentos", null, 51, 0.23, 6.3, 2.7, 0.62, 0.51, 5.9, 5.1],
  ["Molho Barbecue", "BR", "acompanhamentos", null, 40, 0.3, 9.3, 0.07, 0, 0.51, 8.5, 7.5],
  ["Molho Ranch", "BR", "acompanhamentos", null, 109, 0.18, 1.47, 11, 1.8, 0.11, 0.51, 0.48],
  ["Berry Berry feita com Coca Cola Zero Açúcar", "BR", "bebidas-frias", null, 39, 0, 10, 0, 0, 0, 9.1, 9],
  ["Del Valle: Limonada Pink 500ml", "BR", "bebidas-frias", null, 36, 0, 8, 0, 0, 0, 8, 8],
  ["Del Valle: Limonada Pink 400ml", "BR", "bebidas-frias", null, 29, 0, 7, 0, 0, 0, 6, 6],
  ["Del Valle: Limonada Pink 300ml", "BR", "bebidas-frias", null, 22, 0, 5, 0, 0, 0, 5, 5],
  ["Coca-Cola 300ml", "BR", "bebidas-frias", null, 125, 0, 32, 0, 0, 0, 32, 32],
  ["Coca-Cola 500ml", "BR", "bebidas-frias", null, 209, 0, 53, 0, 0, 0, 53, 53],
  ["Coca-Cola Zero Açúcar 300ml", "BR", "bebidas-frias", null, 0, 0, 0, 0, 0, 0, 0, 0],
  ["Coca-Cola Zero Açúcar 500ml", "BR", "bebidas-frias", null, 0, 0, 0, 0, 0, 0, 0, 0],
  ["Fanta Laranja 300ml", "BR", "bebidas-frias", null, 119, 0, 29, 0, 0, 0, 28, 28],
  ["Fanta Laranja 400ml", "BR", "bebidas-frias", null, 160, 0, 39, 0, 0, 0, 37, 37],
  ["Fanta Laranja 500ml", "BR", "bebidas-frias", null, 198, 0, 48, 0, 0, 0, 46, 46],
  ["Fanta Guaraná 300ml", "BR", "bebidas-frias", null, 120, 0, 29, 0, 0, 0, 29, null],
  ["Fanta Guaraná 400ml", "BR", "bebidas-frias", null, 160, 0, 39, 0, 0, 0, 39, 3.9],
  ["Fanta Guaraná 500ml", "BR", "bebidas-frias", null, 200, 0, 48, 0, 0, 0, 48, null],
  ["Sprite Sem Açúcar 300ml", "BR", "bebidas-frias", null, 5, 0, 0, 0, 0, 0, 0, 0],
  ["Sprite Sem Açúcar 400ml", "BR", "bebidas-frias", null, 6, 0, 0, 0, 0, 0, null, null],
  ["Sprite Sem Açúcar 500ml", "BR", "bebidas-frias", null, 8, 0, 1, 0, 0, 0, 1, 0],
  ["Água Mineral", "BR", "bebidas-frias", null, 0, 0, 0, 0, 0, 0, 0, 0],
  ["Red Bull Energy Drink 250ml", "BR", "bebidas-frias", null, 110, 0, 28, 0, 0, 0, 28, 28],
  ["Del Valle Laranja 300ml", "BR", "bebidas-frias", null, 120, 0, 29, 0, 0, 0, 28, 14],
  ["Del Valle Laranja 400ml", "BR", "bebidas-frias", null, 160, 0, 38, 0, 0, 0, 38, 19],
  ["Del Valle Laranja 500ml", "BR", "bebidas-frias", null, 200, 0, 48, 0, 0, 0, 47, 24],
  ["Del Valle Uva 300ml", "BR", "bebidas-frias", null, 120, 0, 28, 0, 0, 0, 28, 14],
  ["Del Valle Uva 400ml", "BR", "bebidas-frias", null, 156, 0, 38, 0, 0, 0, 38, 19],
  ["Del Valle Uva 500ml", "BR", "bebidas-frias", null, 200, 0, 47, 0, 0, 0, 47, 24],
  ["M.Fruit sabor Laranja 300ml", "BR", "bebidas-frias", null, 88, 0.3, 21, 0.3, 0.1, 0.1, 20, 13],
  ["M.Fruit sabor Laranja 400ml", "BR", "bebidas-frias", null, 109, 1, 26, 0, null, 0.7, 25.5, 17.6],
  ["M.Fruit sabor Laranja 500ml", "BR", "bebidas-frias", null, 146, 0.5, 34, 0.3, 0.2, 0.2, 33, 22],
  ["M.Fruit sabor uva 300ml", "BR", "bebidas-frias", null, 102, 0.5, 24, 0.2, 0, 0.7, 24, null],
  ["M.Fruit sabor Uva 400ml", "BR", "bebidas-frias", null, 125, 0, 31, 0, 0, 0.3, 18.3, 18.3],
  ["M.Fruit sabor uva 500ml", "BR", "bebidas-frias", null, 170, 0.8, 40, 0.3, 0, 1.1, 39, 23],
  ["Suco 100% Uva (McLanche Feliz)", "BR", "bebidas-frias", null, 112, 0, 28, 0, 0, 0, 26, 0],
  ["McCafé Canadá Quente", "BR", "bebidas-quentes", null, 100, 3, 15, 3, 1.9, 0.1, 14.2, 9.6],
  ["Café Premium 100ml", "BR", "bebidas-quentes", null, 4, 0.2, 0.9, 0, 0, 0.5, 0, 0],
  ["Café Premium 200ml", "BR", "bebidas-quentes", null, 8, 0.4, 1.8, 0, 0, 1, 0, 0],
  ["Café Premium 300ml", "BR", "bebidas-quentes", null, 12, 0.6, 2.7, 0, 0, 1.5, 0, 0],
  ["Café com Leite 200ml", "BR", "bebidas-quentes", null, 53, 4.2, 6.8, 1, 0.6, 0.4, 6.2, 0],
  ["Café com Leite 300ml", "BR", "bebidas-quentes", null, 79, 6.4, 10, 1.4, 0.9, 0.6, 9.4, 0],
  ["Capuccino 200ml", "BR", "bebidas-quentes", null, 74, 4.2, 11, 1.3, 0.73, 2.4, 9.2, 5],
  ["Capuccino 300ml", "BR", "bebidas-quentes", null, 119, 6.9, 17, 2.1, 1.2, 3.5, 15, 7.5],
  ["Chocolate Quente 200ml", "BR", "bebidas-quentes", null, 119, 8, 16, 2.3, 1.3, 1.8, 15, 5],
  ["Chocolate Quente 300ml", "BR", "bebidas-quentes", null, 178, 12, 24, 3.4, 2, 2.7, 23, 7.5],
  ["Pão de Queijo", "BR", "cafe-da-manha", null, 145, 3.2, 19, 6.9, 6, 0.86, 0.67, 0],
  ["Mini Pão de Queijo", "BR", "cafe-da-manha", 90, 227, 6.5, 24, 11, 6.8, 0.63, null, null],
  ["Pão de queijo recheado com molho com queijo tipo cheddar", "BR", "cafe-da-manha", null, 189, 4.5, 21, 9.5, 4.5, 0.8, 2.1, 0],
  ["Queijo Quente", "BR", "cafe-da-manha", null, 314, 12, 41, 11, 6, 1.7, 6.7, 5.4],
  ["Pão tipo Brioche na Chapa", "BR", "cafe-da-manha", null, 280.5, 7.3, 38.6, 10.8, 5.8, 2.6, 10.7, 10.4],
  ["Egg Burger", "BR", "cafe-da-manha", null, 414, 22, 41, 18, 8, 1.8, 6, 5.4],
  ["Egg Cheese Bacon", "BR", "cafe-da-manha", null, 383, 20, 41, 16, 7, 1.7, 6.1, 5.4],
  ["Duplo Egg Cheese Bacon", "BR", "cafe-da-manha", null, 443, 25, 42, 20, 8, 1.7, 6.1, 5.4],
  ["Tasty Turbo Bacon 2 carnes", "BR", "familia-tasty", null, 1158, 63, 41, 82, 33, 4, 10, 5],
  ["Tasty Turbo Bacon 1 carne", "BR", "familia-tasty", null, 888, 43, 41, 61, 24, 4, 10, 5],
  ["Tasty Turbo 1 carne", "BR", "familia-tasty", null, 800, 36, 41, 55, 22, 3.9, 10.1, 5],
  ["Tasty Turbo 2 carnes", "BR", "familia-tasty", null, 1070, 56, 41, 76, 31, 4.4, 10.1, 5.2],
  ["Chester Club", "BR", "lancamentos", null, 615, 33, 27.8, 25, 7.1, 3.6, 10.6, null],
  ["Big Mac BLT", "BR", "lancamentos", null, 543, 29, 42, 28, 11.2, 3.6, 9.2, 4.4],
  ["Sundae Pistache", "BR", "lancamentos", null, 329, 7, 38, 16, 6.5, 1.1, 37.4, 24.1],
  ["McShake Pistache", "BR", "lancamentos", null, 601, 11, 79, 27, 12.5, 0.6, 77.3, 49.8],
  ["McColosso feito com Kit Kat", "BR", "lancamentos", null, 211, 3, 32, 8, 4.4, 1.7, null, null],
  ["McFlurry feito com Kit Kat e Leite em Po Mais Querido do Brasil", "BR", "lancamentos", null, 757, 16, 102, 32, 18, 3.1, 96.9, 63.7],
  ["McCafé Canadá Gelado", "BR", "mccafe", null, 120, 3, 20, 3, 1.9, 0.1, 19, 14.5],
  ["Cookies de baunilha", "BR", "mccafe", null, 205, 2.2, 30, 8.6, 4.3, 1.7, 16, 16],
  ["Cookies de chocolate", "BR", "mccafe", null, 199, 2.6, 28, 8.5, 3.6, 2.2, 15, 15],
  ["Panini com queijo e bacon", "BR", "mccafe", null, 220, 7.8, 21, 12, 5.3, 0.6, 1.5, 0],
  ["Folhado com Queijo e Tomate", "BR", "mccafe", null, 416, 8, 36, 26, 15, 1.5, 3.7, 2.7],
  ["Croissant de Chocolate", "BR", "mccafe", null, 407, 6.9, 42, 23, 9, 3, 18, 15],
  ["Espresso Curto (Ristretto)", "BR", "mccafe", null, 1, 0, 0, 0, null, null, null, null],
  ["Espresso Simples", "BR", "mccafe", null, 1, 0, 0, 0, null, null, null, null],
  ["Café Americano", "BR", "mccafe", null, 2, 0, 0, 0, null, null, null, null],
  ["Espresso Duplo", "BR", "mccafe", null, 2, 0, 0, 0, null, null, null, null],
  ["Macchiato", "BR", "mccafe", null, 13, 1, 2, 0, null, null, null, null],
  ["Caffé Latte", "BR", "mccafe", null, 39, 3, 4, 1, null, null, null, null],
  ["Cappuccino", "BR", "mccafe", null, 196, 8, 31, 4, null, null, null, null],
  ["Chocolate Quente", "BR", "mccafe", null, 143, 8, 22, 3, null, null, null, null],
  ["Iced Mix Café", "BR", "mccafe", null, 293, 8, 46, 8, null, null, null, null],
  ["Iced Mix Morango", "BR", "mccafe", null, 189, 5, 36, 3, null, null, null, null],
  ["Café Chantilly", "BR", "mccafe", null, 240, 1.4, 35, 11, 7.4, 4.4, 34, 34],
  ["Moca Mix", "BR", "mccafe", null, 326, 4.2, 35, 14, 9.2, 4.3, null, null],
  ["Smoothie de Laranja", "BR", "mccafe", 237, 93, 3.4, 17, 0.8, 0.5, null, 17, 6.2],
  ["Smoothie de Uva", "BR", "mccafe", 237, 93, 3.4, 17, 0.8, 0.5, null, 17, 6.2],
  ["McShake de Café", "BR", "mccafe", 237, 326, 6.2, 56, 8.8, 4.8, 0.25, 55, 46],
  ["Affogato", "BR", "mccafe", 237, 100, 2, 17, 3, 2, null, 17, 11],
  ["Iced Latte", "BR", "mccafe", 237, 245, 3, 51, 3, 2, 0.9, 4.7, 0],
  ["SuperMc", "BR", "mequi-1000", null, 795, 38, 42, 54, 21, 4, 9.2, 6.2],
  ["Caldo&Freddo Chocolate", "BR", "mequi-1000", null, 483, 5.6, 77, 17, 8.9, 3.1, 58, 50],
  ["Caldo&Freddo Morango", "BR", "mequi-1000", null, 468, 5.4, 81, 13, 6.8, 1.8, 60, 52],
  ["Caldo&Freddo Caramelo", "BR", "mequi-1000", null, 488, 5.8, 83, 15, 7.6, 1.3, 55, 45],
  ["McFloat", "BR", "mequi-1000", null, 144, 2.3, 27, 3.2, 2.7, null, 27, 22],
  ["Brabo Brabissímo 1 Carne", "BR", "sanduiches-de-carne-bovina", null, 988, 37, 50, 71, 22, 4, 16, 13],
  ["Brabo SmokeHouse 1 Carne", "BR", "sanduiches-de-carne-bovina", null, 941, 41, 55, 62, 21, 3, 19, 17],
  ["Brabo SmokeHouse", "BR", "sanduiches-de-carne-bovina", null, 1211, 61, 55, 83, 30, 4, 19, 17],
  ["Brabo Brabissímo Carne", "BR", "sanduiches-de-carne-bovina", null, 1244, 58, 51, 90, 31, 4.4, 16, 11],
  ["Duplo Cheeseburger", "BR", "sanduiches-de-carne-bovina", null, 428, 25, 31, 22, 12, 2, 8, 5],
  ["Cheddar McMelt", "BR", "sanduiches-de-carne-bovina", null, 509, 29, 33, 29, 14, 3.2, 7.5, 3.9],
  ["Duplo Cheddar McMelt", "BR", "sanduiches-de-carne-bovina", null, 854, 52, 36, 56, 27.6, 4.7, 9.5, 3.9],
  ["Big Mac", "BR", "sanduiches-de-carne-bovina", null, 524, 26, 43, 27, 10, 1.9, 10, 4.7],
  ["Duplo Quarterão", "BR", "sanduiches-de-carne-bovina", null, 836, 52, 39, 52, 25, 3.2, 11, 6.9],
  ["Quarterão com Queijo", "BR", "sanduiches-de-carne-bovina", null, 566, 32, 39, 31, 15, 2.8, 11, 6.9],
  ["McNífico Bacon", "BR", "sanduiches-de-carne-bovina", null, 595, 32, 40, 34, 14, 4, 11.2, 7.1],
  ["Duplo Burger Bacon", "BR", "sanduiches-de-carne-bovina", null, 441, 27, 35, 22, 10, 2.6, 8.8, 6.6],
  ["Triplo Burger", "BR", "sanduiches-de-carne-bovina", null, 549, 34, 36, 29, 15, 3, 9.6, 6.6],
  ["Cheeseburger", "BR", "sanduiches-de-carne-bovina", null, 291, 15, 30, 12, 6.1, 1.7, 6.7, 5.1],
  ["Hamburger", "BR", "sanduiches-de-carne-bovina", 101, 242, 13, 29, 8, 3.6, 1.7, 5.9, 5.1],
  ["McChicken Duplo", "BR", "sanduiches-de-frango", null, 665, 31, 53, 36, 6, 4.2, 12, 8.7],
  ["McCrispy Chicken Legend", "BR", "sanduiches-de-frango", null, 900, 37, 65, 55, 12, 4.3, 16, 8.7],
  ["McCrispy Chicken Deluxe", "BR", "sanduiches-de-frango", 303, 593, 32, 53, 28, 5, 4.8, 9.8, 9.2],
  ["McChicken Bacon", "BR", "sanduiches-de-frango", null, 409, 18, 42, 19, 4.1, 2.9, 6.7, 5.7],
  ["McChicken", "BR", "sanduiches-de-frango", null, 403, 17, 42, 18, 3.5, 3, 6.8, 5.8],
  ["Chicken Jr.", "BR", "sanduiches-de-frango", 171, 349, 12, 43, 15, 2.8, 2.4, 6.5, 5.5],
  ["Casquinha Creme Crocante", "BR", "sobremesas", null, 285, 4, 44, 10, 4, 1, 37, 26],
  ["McColosso Creme Crocante", "BR", "sobremesas", null, 286, 5, 46, 9, null, 1, 32, 25],
  ["Casquinha Baunilha", "BR", "sobremesas", null, 170, 3.2, 31, 3.9, 2.1, 0.37, 26, 21],
  ["Casquinha Chocolate", "BR", "sobremesas", null, 165, 3.4, 29, 3.9, 1.8, 0.4, 18, 16],
  ["Casquinha Mista", "BR", "sobremesas", null, 167, 3.3, 30, 3.9, 1.9, 0.4, 22, 19],
  ["Casquinha recheada chocolate", "BR", "sobremesas", null, 226.5, 3.5, 42, 5.2, 2.9, 1.2, 33, 25.9],
  ["Casquinha recheada caramelo", "BR", "sobremesas", null, 229.5, 3.5, 44.1, 4.3, 2.6, 0.5, 30.8, 23.3],
  ["McColosso Chocolate", "BR", "sobremesas", null, 245, 4, 47, 5, 2, 0.5, 31, 21],
  ["McColosso Caramelo", "BR", "sobremesas", null, 269, 4.4, 52, 5, 2.6, 0.58, 35, 31],
  ["McColosso recheado chocolate", "BR", "sobremesas", null, 313.6, 4.6, 59.2, 7, 3.8, 2.1, 44, 36.9],
  ["Sundae chocolate", "BR", "sobremesas", null, 322, 6, 50, 12, 5, 2.5, 50, 37],
  ["Sundae morango", "BR", "sobremesas", null, 298, 6, 50, 9, 3, 0.8, 48, 35],
  ["Sundae caramelo", "BR", "sobremesas", null, 307, 5.4, 51, 9.2, 3.8, 0.97, 41, 35],
  ["Top Sundae chocolate", "BR", "sobremesas", null, 466, 10, 76, 14, 5, 0.9, 69, 44],
  ["Top Sundae morango", "BR", "sobremesas", null, 485, 10, 80, 14, 5, 0.9, 73, 48],
  ["Top Sundae caramelo", "BR", "sobremesas", null, 401, 7.1, 67, 12, 4.4, 1.3, 55, 46],
  ["McFlurry M&M's chocolate", "BR", "sobremesas", null, 502, 6.2, 81, 17, 10, 3.6, 77, 70],
  ["McFlurry M&M's morango", "BR", "sobremesas", null, 467, 5.9, 80, 14, 8, 2.2, 75, 68],
  ["McFlurry Ovomaltine Rocks chocolate", "BR", "sobremesas", null, 431, 5.2, 74, 13, 7.5, 3.4, 63, 59],
  ["McFlurry Ovomaltine Rocks morango", "BR", "sobremesas", 226, 453, 5.6, 86, 9.8, 7.2, 2.3, 72, 66],
  ["McShake Ovomaltine", "BR", "sobremesas", null, 635, 10, 120, 13, 7, 2.5, 105, 78],
  ["McShake Kopenhagen", "BR", "sobremesas", null, 758, 11, 110, 30, 18, 6.1, 110, 95],
  ["McShake Morango", "BR", "sobremesas", null, 575, 8, 111, 11, 6, null, 111, 82],
  ["McShake Caramelo com farofa crocante de amendoim", "BR", "sobremesas", null, 437, 5.4, 79, 9.2, 3.8, 0.97, 70, 58],
  ["Torta de Maçã", "BR", "sobremesas", null, 154, 1.8, 27, 4.5, 2.3, 0.8, 12, 8.4],
  ["Torta de Banana", "BR", "sobremesas", null, 152, 2.1, 26, 4.4, 2.3, 0.6, 13, 8.1],
  ["Petit Suisse do Méqui", "BR", "sobremesas", null, 40, 2.3, 4.7, 1.3, 0.8, 0, 4.7, 3.6],
];
// FILAS-FIN

const PAISES = { AR: "Argentina", BR: "Brasil" };
// Para encontrar lo de Brasil buscando en castellano (y lo de acá con las palabras de siempre).
const PALABRAS = {
  acompanhamentos: "papas fritas complementos salsa",
  "bebidas-frias": "bebida gaseosa jugo",
  "bebidas-quentes": "bebida cafe",
  "cafe-da-manha": "desayuno",
  "sanduiches-de-carne-bovina": "hamburguesa sandwich carne",
  "sanduiches-de-frango": "pollo sandwich",
  "familia-tasty": "hamburguesa",
  sobremesas: "postre helado cono",
  mccafe: "cafe",
  "papas-y-complementos": "papas fritas",
  "sandwiches-de-pollo": "pollo",
  postres: "postre helado",
  bebidas: "bebida gaseosa",
};
const SINONIMOS = [[/casquinha/i, "cono"], [/batata|fritas/i, "papas"], [/frango|chicken/i, "pollo"], [/queijo/i, "queso"], [/morango/i, "frutilla"], [/sorvete/i, "helado"]];

const normalizar = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").toLowerCase();
const redondo = (n) => Math.round(n * 10) / 10;
const mismo = (a, b) => ["kcal", "p", "c", "g"].every((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 0.5);

// Lo de cada unidad (lo que publica el sitio).
function unidadDe([, , , peso, kcal, p, c, g, sat, fib, azt, az]) {
  const v = { kcal, p, c, g };
  if (sat != null) v.sat = sat;
  if (fib != null) v.fib = fib;
  if (azt != null) v.azt = azt;
  if (az != null) v.az = az;
  return { peso, v };
}

function armar(fila, marca, pais) {
  const [nombre, , categoria] = fila;
  const { peso, v } = unidadDe(fila);
  const base = {
    id: `mcd-${pais.toLowerCase()}-${normalizar(nombre).replace(/\W+/g, "-")}`,
    nombre,
    marca,
    fuente: "etiqueta",
    indice: normalizar(`${nombre} ${categoria.replace(/-/g, " ")} ${PALABRAS[categoria] || ""} ${SINONIMOS.filter(([re]) => re.test(nombre)).map(([, w]) => w).join(" ")} mcdonalds mc donalds mcdonald mac donalds ${marca}`),
  };
  if (peso > 0) {
    const por100 = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redondo((x * 100) / peso)]));
    return { ...base, por100, medidas: [{ nombre: "unidad", g: peso }], porcion: { nombre: "1 unidad", g: peso } };
  }
  // Sin el peso: los valores son los de una unidad (como lo importado por porciones).
  return { ...base, por100: v, unidad: { nombre: "unidad", g: 100 }, cantidad: 1, gramos: 100, porPorcion: true };
}

// Si el mismo producto da lo mismo en los dos países, va una sola vez.
const BASE = (() => {
  const lista = [];
  const porNombre = new Map();
  for (const fila of FILAS) {
    const clave = normalizar(fila[0]);
    const otro = porNombre.get(clave);
    if (otro && otro.fila[1] !== fila[1] && mismo(unidadDe(otro.fila).v, unidadDe(fila).v)) {
      const conPeso = otro.fila[3] > 0 ? otro.fila : fila;
      lista[otro.i] = armar(conPeso, "McDonald's Argentina y Brasil", "ar-br");
      continue;
    }
    porNombre.set(clave, { fila, i: lista.length });
    lista.push(armar(fila, `McDonald's ${PAISES[fila[1]]}`, fila[1]));
  }
  return lista;
})();

export const productosMcDonalds = () => BASE;

export function buscarMcDonalds(texto) {
  const partes = normalizar(texto).split(/\s+/).filter((p) => p && p !== "de").map((p) => (p.length > 3 ? p.replace(/e?s$/, "") : p));
  if (!partes.length) return [];
  const hallados = BASE.filter((a) => {
    const palabras = a.indice.split(" ");
    return partes.every((p) => palabras.some((w) => w.startsWith(p)));
  });
  // Primero lo que empieza con lo escrito, después Argentina y los nombres más cortos.
  const empieza = (a) => (normalizar(a.nombre).startsWith(partes[0]) ? 0 : 1);
  const pais = (a) => (a.marca.includes("Argentina") ? 0 : 1);
  return hallados.sort((a, b) => empieza(a) - empieza(b) || pais(a) - pais(b) || a.nombre.length - b.nombre.length);
}
