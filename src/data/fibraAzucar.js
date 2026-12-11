// Fibra y azúcares (g cada 100 g) de las comidas típicas de alimentos-ar.js, para el ratio (src/lib/ratio.js).
// Valores de referencia aproximados (tablas USDA y etiquetas argentinas comunes). Están solo los que tienen
// carbohidratos: en lo demás (carnes, quesos, aceites) la fibra es cero y el azúcar casi nada.
// Formato: nombre (igual que en alimentos-ar.js): [fibra, azúcares totales]
// Para el ratio cuenta el azúcar AGREGADO (el de golosinas, gaseosas, jugos, dulces): el de la fruta, la leche o
// la verdura no resta. Los que lo tienen agregado están en AGREGADO (ahí se toma todo su azúcar como agregado).
export const FIBRA_AZUCAR = {
  // Carnes, milanesas, pescados
  "Matambre a la pizza": [0.5, 1.5], "Albóndigas con salsa": [1, 3], "Nuggets de pollo": [1, 0.5], "Medallón de pollo rebozado": [1, 0.5],
  "Hígado a la plancha": [0, 0], "Morcilla": [0.5, 0.5], "Salchicha": [0, 1],
  "Milanesa de carne frita": [1, 1], "Milanesa de carne al horno": [1, 1], "Milanesa de pollo frita": [1, 1], "Milanesa de pollo al horno": [1, 1],
  "Milanesa napolitana": [1, 2], "Milanesa a caballo": [0.8, 1], "Milanesa de soja": [4, 2], "Milanesa de berenjena": [3, 3],
  "Merluza rebozada": [0.8, 0.5], "Rabas": [0.8, 0.5],
  // Lácteos
  "Leche entera": [0, 4.7], "Leche parcialmente descremada": [0, 4.8], "Leche descremada": [0, 5], "Leche de almendras sin azúcar": [0.4, 0],
  "Leche de avena": [0.8, 3.5], "Leche chocolatada": [0.5, 10], "Leche en polvo entera": [0, 38], "Yogur entero": [0, 5], "Yogur descremado": [0, 6],
  "Yogur griego natural": [0, 4], "Yogur bebible": [0, 11], "Yogur con cereales": [1, 13], "Queso cottage": [0, 2.7], "Queso untable": [0, 3],
  "Queso untable light": [0, 4], "Ricota": [0, 0.3], "Ricota descremada": [0, 3], "Crema de leche": [0, 3], "Dulce de leche": [0, 50], "Dulce de leche light": [0, 36],
  // Panes y galletitas
  "Pan francés": [2.5, 2], "Pan lactal blanco": [2.5, 5], "Pan lactal integral": [6, 5], "Pan de hamburguesa": [2, 6], "Pan de pancho": [2, 6],
  "Pan árabe": [2.2, 1.5], "Tortilla de trigo": [3, 3], "Tostada": [4, 5], "Bizcochitos de grasa": [2, 2], "Grisines": [3, 3], "Galletitas de agua": [2.5, 2],
  "Galletitas de salvado": [8, 3], "Galletitas dulces": [2, 25], "Galletitas rellenas": [1.5, 35], "Galleta de arroz": [4, 1], "Chipá": [0.5, 1],
  // Facturas y dulces
  "Medialuna de manteca": [2, 12], "Medialuna de grasa": [2, 10], "Factura con dulce de leche": [1.5, 25], "Bola de fraile": [1.5, 20],
  "Cañoncito de dulce de leche": [1, 25], "Churro": [1.5, 10], "Alfajor de maicena": [1, 35], "Alfajor de chocolate": [2, 40], "Alfajor triple": [2, 42],
  "Alfajor de arroz": [2, 30], "Barrita de cereal": [4, 25], "Barrita proteica": [8, 10], "Chocolate con leche": [3, 52], "Chocolate amargo 70%": [11, 24],
  "Bombón": [2, 50], "Turrón de maní": [3, 45], "Caramelos": [0, 80], "Torta de chocolate": [2, 35], "Chocotorta": [1, 30], "Budín": [1, 30],
  "Bizcochuelo": [1, 30], "Brownie": [2, 38], "Cookies con chips": [2, 35], "Pastafrola": [1.5, 30], "Lemon pie": [0.5, 28], "Cheesecake": [0.5, 20],
  "Flan con dulce de leche": [0, 28], "Arroz con leche": [0.2, 12], "Postre de leche": [0.5, 16], "Gelatina": [0, 13], "Helado": [0.5, 21], "Helado de agua": [0, 20],
  "Dulce de membrillo": [1.5, 60], "Dulce de batata": [1, 60], "Dulce de boniato": [1, 60], "Vigilante": [0.5, 22], "Panqueque": [1, 5],
  "Panqueque con dulce de leche": [0.8, 22], "Pancakes de avena": [3, 4],
  // Platos
  "Empanada de carne al horno": [1.5, 2], "Empanada de carne frita": [1.5, 2], "Empanada de jamón y queso": [1.2, 2], "Empanada de pollo": [1.5, 2],
  "Empanada de humita": [2, 4], "Empanada caprese": [1.5, 2], "Empanada de verdura": [2.5, 2], "Empanada árabe": [2, 2], "Choripán": [1.5, 2],
  "Locro": [2.5, 1.5], "Guiso de lentejas": [3.5, 1.5], "Guiso de arroz": [1, 1.5], "Carbonada": [1.8, 4], "Puchero": [1.5, 2], "Pastel de papa": [1.2, 1.5],
  "Tarta de jamón y queso": [1, 2], "Tarta de verdura": [1.8, 2], "Pizza de muzzarella": [2, 3], "Pizza fugazzeta": [2, 3], "Pizza napolitana": [2, 3],
  "Pizza de jamón y morrones": [2, 3], "Fainá": [4, 1], "Ñoquis de papa": [1.5, 1], "Ravioles de ricota": [1.5, 1], "Sorrentinos de jamón y queso": [1.5, 1],
  "Canelones de verdura": [1.5, 2], "Lasaña": [1.5, 3], "Fideos cocidos": [1.8, 0.6], "Fideos integrales cocidos": [3.9, 0.8], "Fideos secos (crudos)": [3, 2.7],
  "Fideos con tuco": [2, 3], "Fideos con manteca y queso": [1.6, 1], "Fideos con bolognesa": [2, 3], "Arroz blanco cocido": [0.4, 0.1],
  "Arroz integral cocido": [1.8, 0.4], "Arroz crudo": [1.3, 0.1], "Arroz con pollo": [0.6, 0.5], "Quinoa cocida": [2.8, 0.9], "Polenta cocida": [0.8, 0.3],
  "Polenta con queso": [0.8, 0.5], "Cuscús cocido": [1.4, 0.1], "Papas fritas": [3.5, 0.3], "Papas fritas de paquete": [4.4, 0.5], "Puré de papas": [1.5, 1.5],
  "Papa hervida": [1.8, 0.9], "Papa al horno": [2.1, 1.2], "Batata hervida": [2.5, 5.7], "Batata al horno": [3.3, 6.5], "Batata cruda": [3, 4.2],
  "Batatas fritas": [3, 5], "Puré de batata": [2.5, 6], "Boniato hervido": [2.5, 5.7], "Boniato al horno": [3.3, 6.5], "Boniato crudo": [3, 4.2],
  "Boniatos fritos": [3, 5], "Puré de boniato": [2.5, 6], "Mandioca hervida": [1.8, 1.7], "Tortilla de papa": [1.2, 1], "Revuelto gramajo": [1.5, 0.5],
  "Pollo al horno con papas": [1, 0.5], "Wok de pollo y verduras": [1.5, 3], "Ensalada César": [1, 1.5], "Ensalada mixta": [1.5, 2.5], "Ensalada rusa": [1.5, 2.5],
  "Ensalada de frutas": [1.5, 11], "Verduras grilladas": [2.5, 3.5], "Sopa de verduras": [1.2, 2], "Sopa crema": [0.8, 2],
  "Hamburguesa completa con pan": [1.2, 4], "Hamburguesa doble con queso": [1, 4], "Pancho": [1, 4], "Sándwich de miga de jamón y queso": [1.5, 3],
  "Tostado de jamón y queso": [1.5, 3], "Sándwich de jamón y queso": [1.8, 3], "Sándwich de milanesa": [1.5, 3], "Lomito completo": [1.2, 3],
  "Wrap de pollo": [1.5, 2], "Burrito": [2.5, 1.5], "Sushi": [0.5, 5], "Sushi Philadelphia roll": [0.5, 5], "Hummus": [6, 0.3],
  "Medallón de lentejas": [5, 1.5], "Hamburguesa vegetal": [4, 2],
  // Legumbres y verduras
  "Lentejas cocidas": [8, 1.8], "Garbanzos cocidos": [7.6, 4.8], "Porotos cocidos": [6.4, 0.3], "Arvejas": [5.5, 5.7], "Choclo en granos": [2, 3],
  "Choclo cocido": [2.4, 4.5], "Tomate": [1.2, 2.6], "Tomate cherry": [1.2, 2.6], "Lechuga": [1.3, 0.8], "Rúcula": [1.6, 2], "Espinaca cocida": [2.4, 0.4],
  "Acelga cocida": [2.1, 1.1], "Zanahoria": [2.8, 4.7], "Cebolla": [1.7, 4.2], "Morrón": [2.1, 4.2], "Brócoli cocido": [3.3, 1.4], "Coliflor cocida": [2.3, 2],
  "Zapallito cocido": [1, 2.5], "Zapallo cocido": [1.5, 3], "Berenjena cocida": [2.5, 3.2], "Champiñones": [1, 2], "Remolacha cocida": [2, 8],
  "Chauchas cocidas": [3.2, 1.6], "Repollo": [2.5, 3.2], "Pepino": [0.5, 1.7], "Palmitos": [2.4, 0], "Aceitunas": [3.3, 0],
  // Frutas
  "Banana": [2.6, 12.2], "Manzana": [2.4, 10.4], "Naranja": [2.4, 9.4], "Mandarina": [1.8, 10.6], "Pera": [3.1, 9.8], "Durazno": [1.5, 8.4], "Pelón": [1.7, 7.9],
  "Damasco": [2, 9.2], "Ciruela": [1.4, 9.9], "Kiwi": [3, 9], "Frutillas": [2, 4.9], "Arándanos": [2.4, 10], "Frambuesas": [6.5, 4.4], "Cerezas": [2.1, 12.8],
  "Uvas": [0.9, 15.5], "Ananá": [1.4, 9.9], "Sandía": [0.4, 6.2], "Melón": [0.9, 7.9], "Mango": [1.6, 13.7], "Pomelo": [1.6, 6.9], "Higo": [2.9, 16.3],
  "Maracuyá": [10.4, 11.2], "Palta": [6.7, 0.7], "Limón": [2.8, 2.5], "Dátiles": [7, 63], "Pasas de uva": [3.7, 59], "Coco rallado": [16, 6],
  // Frutos secos y semillas
  "Maní tostado": [8.5, 4], "Almendras": [12.5, 4.4], "Nueces": [6.7, 2.6], "Castañas de cajú": [3.3, 5.9], "Pistachos": [10.6, 7.7], "Mix de frutos secos": [8, 5],
  "Semillas de chía": [34, 0], "Semillas de girasol": [8.6, 2.6], "Semillas de lino": [27, 1.6], "Pochoclos": [10, 1], "Maní con chocolate": [4, 40],
  // Cereales, harinas, endulzantes, untables y salsas
  "Avena": [10, 1], "Granola": [7, 20], "Copos de maíz": [3, 8], "Harina de trigo": [2.7, 0.3], "Maicena": [0.9, 0], "Harina integral": [11, 0.4],
  "Harina leudante": [2.7, 0.3], "Polvo de hornear": [0.2, 0], "Levadura seca": [27, 0], "Esencia de vainilla": [0, 13], "Chips de chocolate": [6, 50],
  "Ralladura de limón": [10.6, 4.2], "Azúcar mascabo": [0, 97], "Azúcar": [0, 100], "Miel": [0.2, 82], "Mermelada": [1, 48], "Mermelada light": [1, 25],
  "Cacao amargo en polvo": [33, 1.8], "Cacao en polvo con azúcar": [6, 75], "Pasta de maní": [6, 9], "Crema de avellanas": [3.4, 57], "Mayonesa light": [0, 4],
  "Ketchup": [0.3, 22], "Mostaza": [3.3, 0.9], "Salsa golf": [0, 7], "Chimichurri": [1, 1], "Salsa de soja": [0.8, 0.4], "Salsa de tomate": [1.5, 5],
  "Pesto": [1.5, 1], "Aceto balsámico": [0, 15], "Proteína en polvo": [1, 4],
  // Bebidas
  "Agua saborizada": [0, 4.5], "Café con leche": [0, 3.6], "Capuchino": [0, 5], "Jugo de naranja exprimido": [0.2, 8.4], "Jugo en caja": [0.2, 10],
  "Jugo en polvo": [0, 7.5], "Gaseosa cola común": [0, 10.6], "Gaseosa lima limón": [0, 10], "Gaseosa de naranja": [0, 11.5], "Agua tónica": [0, 8.8],
  "Bebida isotónica": [0, 6], "Bebida energizante": [0, 11], "Licuado de banana con leche": [0.5, 10], "Cerveza rubia": [0, 0], "Cerveza negra": [0, 0],
  "Vino tinto": [0, 0.6], "Vino blanco": [0, 1], "Espumante": [0, 1.5], "Fernet con cola": [0, 9], "Gin tonic": [0, 6], "Aperol spritz": [0, 9],
};

export const AGREGADO = new Set([
  "Matambre a la pizza", "Albóndigas con salsa", "Milanesa napolitana",
  "Leche chocolatada", "Yogur bebible", "Yogur con cereales", "Dulce de leche", "Dulce de leche light",
  "Pan lactal blanco", "Pan lactal integral", "Pan de hamburguesa", "Pan de pancho", "Tostada", "Galletitas dulces", "Galletitas rellenas",
  "Medialuna de manteca", "Medialuna de grasa", "Factura con dulce de leche", "Bola de fraile", "Cañoncito de dulce de leche", "Churro",
  "Alfajor de maicena", "Alfajor de chocolate", "Alfajor triple", "Alfajor de arroz", "Barrita de cereal", "Barrita proteica",
  "Chocolate con leche", "Chocolate amargo 70%", "Bombón", "Turrón de maní", "Caramelos", "Torta de chocolate", "Chocotorta", "Budín",
  "Bizcochuelo", "Brownie", "Cookies con chips", "Pastafrola", "Lemon pie", "Cheesecake", "Flan con dulce de leche", "Arroz con leche",
  "Postre de leche", "Gelatina", "Helado", "Helado de agua", "Dulce de membrillo", "Dulce de batata", "Dulce de boniato", "Vigilante",
  "Panqueque con dulce de leche", "Hamburguesa completa con pan", "Hamburguesa doble con queso", "Pancho", "Sushi", "Sushi Philadelphia roll",
  "Granola", "Copos de maíz", "Esencia de vainilla", "Chips de chocolate", "Azúcar mascabo", "Azúcar", "Miel", "Mermelada", "Mermelada light",
  "Cacao en polvo con azúcar", "Crema de avellanas", "Ketchup", "Salsa golf", "Aceto balsámico", "Maní con chocolate", "Dátiles", "Pasas de uva",
  "Agua saborizada", "Jugo de naranja exprimido", "Jugo en caja", "Jugo en polvo", "Gaseosa cola común", "Gaseosa lima limón", "Gaseosa de naranja",
  "Agua tónica", "Bebida isotónica", "Bebida energizante", "Fernet con cola", "Gin tonic", "Aperol spritz",
]);

// Para los que no están: sin fibra y con poco azúcar (la lactosa de un queso, nada en una carne).
// fib: fibra, azt: azúcares totales, az: azúcar agregado (g cada 100 g).
export function fibraAzucarTipico(nombre, c) {
  const [fib, azt] = FIBRA_AZUCAR[nombre] || [0, Math.round(c * 5) / 10];
  return { fib, azt, az: AGREGADO.has(nombre) ? azt : 0 };
}
