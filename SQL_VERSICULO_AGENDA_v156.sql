-- MM IBNM v156 — agenda de seis versículos individuais por dia.
-- Horários aleatórios ao longo das 24h, com pelo menos 60 min entre avisos.
-- Fuso operacional: America/Sao_Paulo.
--
-- A agenda cria um token aleatório diretamente no Supabase Vault; não há
-- segredo gravado no ZIP. VAPID_PUBLIC/VAPID_PRIVATE já devem existir no projeto.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE TABLE IF NOT EXISTS public.versiculo_catalogo (
  id integer PRIMARY KEY,
  livro_num smallint NOT NULL,
  livro_nome text NOT NULL,
  capitulo smallint NOT NULL,
  numero smallint NOT NULL,
  texto text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.versiculo_agenda (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data_local date NOT NULL,
  slot smallint NOT NULL,
  agendado_em timestamptz NOT NULL,
  versiculo_id integer NOT NULL REFERENCES public.versiculo_catalogo(id),
  estado text NOT NULL DEFAULT 'pendente'
    CHECK (estado IN ('pendente','processando','enviado','falhou')),
  tentativas smallint NOT NULL DEFAULT 0,
  claim_token uuid,
  reservado_em timestamptz,
  enviado_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (data_local, slot)
);

CREATE INDEX IF NOT EXISTS versiculo_agenda_pendente_idx
  ON public.versiculo_agenda (agendado_em)
  WHERE estado IN ('pendente','processando');

ALTER TABLE public.versiculo_catalogo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.versiculo_agenda ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.versiculo_catalogo FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.versiculo_agenda FROM PUBLIC, anon, authenticated;

-- Token criptográfico para a chamada interna cron → Edge Function.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'mmibnm_versiculo_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(gen_random_bytes(32), 'hex'),
      'mmibnm_versiculo_cron_secret',
      'Autorização interna do agendador de Versículo do momento',
      NULL
    );
  END IF;
END;
$$;

-- Catálogo oficial carregado de biblia-versos.js (638 entradas, Bíblia Livre).
INSERT INTO public.versiculo_catalogo (id, livro_num, livro_nome, capitulo, numero, texto) VALUES
(1, 5, 'Josué', 1, 9, 'Olha que te mando que te esforces e sejas valente: não temas nem desmaies, porque o SENHOR teu Deus será contigo onde quer que fores.'),
(2, 3, 'Números', 6, 24, 'O SENHOR te abençoe, e te guarde:'),
(3, 3, 'Números', 6, 25, 'Faça resplandecer o SENHOR seu rosto sobre ti, e tenha de ti misericórdia:'),
(4, 3, 'Números', 6, 26, 'O SENHOR levante a ti seu rosto, e ponha em ti paz.'),
(5, 4, 'Deuteronômio', 31, 6, 'Esforçai-vos e tende ânimo; não temais, nem tenhais medo deles: que o SENHOR teu Deus é o que vai contigo: não te deixará nem te desamparará.'),
(6, 4, 'Deuteronômio', 31, 8, 'E o SENHOR é o que vai diante de ti; ele será contigo, não te deixará, nem te desamparará; não temas, nem te intimides.'),
(7, 8, '1 Samuel', 16, 7, 'E o SENHOR respondeu a Samuel: Não olhes à sua aparência, nem à sua grande estatura, porque eu o rejeito; porque o SENHOR olha não o que o homem olha; pois que o homem olha o que está diante de seus olhos, mas o SENHOR olha o coração.'),
(8, 13, '2 Crônicas', 7, 14, 'Se se humilhar meu povo, sobre os quais nem nome é invocado, e orarem, e buscarem meu rosto, e se converterem de seus maus caminhos; então eu ouvirei desde os céus, e perdoarei seus pecados, e sararei sua terra.'),
(9, 15, 'Neemias', 8, 10, 'E disse-lhes mais: Ide, comei gorduras, e bebei doçuras, e enviai porções aos que não têm preparado; porque este é um dia consagrado ao nosso Senhor; portanto não vos entristeçais, porque a alegria do SENHOR é vossa força.'),
(10, 17, 'Jó', 19, 25, 'Pois eu sei que meu Redentor vive, e ao fim se levantará sobre a terra;'),
(11, 18, 'Salmos', 1, 1, 'Bem-aventurado o homem que não anda no conselho dos maus, nem fica parado no caminho dos pecadores, nem se senta junto dos escarnecedores.'),
(12, 18, 'Salmos', 1, 2, 'Mas sim, que tem seu prazer na Lei do SENHOR; e medita em sua Lei de dia e de noite.'),
(13, 18, 'Salmos', 1, 3, 'Porque ele será como uma árvore, plantada junto a ribeiros de águas, que dá fruto a seu devido tempo, e suas folhas não caem; e tudo quanto fizer prosperará.'),
(14, 18, 'Salmos', 4, 8, 'Eu deitarei, e dormirei em paz; porque só tu, SENHOR, me fazes descansar seguro.'),
(15, 18, 'Salmos', 5, 3, 'SENHOR, pela manhã ouvirás minha voz; pela manhã apresentarei meu clamor a ti, e ficarei esperando.'),
(16, 18, 'Salmos', 16, 8, 'Ponho ao SENHOR continuamente diante de mim; porque ele está à minha direita; nunca serei abalado.'),
(17, 18, 'Salmos', 16, 11, 'Tu me farás conhecer o caminho da vida; fartura de alegrias há em tua presença; agrados estão em tua mão direita para sempre.'),
(18, 18, 'Salmos', 18, 2, 'O SENHOR é minha rocha, e minha fortaleza, e meu libertador, meu Deus, meu rochedo, em quem confio; é meu escudo, e a força da minha salvação, meu alto refúgio.'),
(19, 18, 'Salmos', 19, 1, 'Os céus declaram a glória de Deus; e o firmamento anuncia a obra de suas mãos.'),
(20, 18, 'Salmos', 19, 14, 'Sejam agradáveis as palavras de minha boca, e o pensamento do meu coração, diante de ti, ó SENHOR, minha rocha e meu Libertador.'),
(21, 18, 'Salmos', 23, 1, 'O SENHOR é meu pastor, nada me faltará.'),
(22, 18, 'Salmos', 23, 2, 'Ele me faz deitar em pastos verdes, e me leva a águas quietas.'),
(23, 18, 'Salmos', 23, 3, 'Ele restaura minha alma, e me guia pelos caminhos da justiça por seu nome.'),
(24, 18, 'Salmos', 23, 4, 'Ainda que eu venha a andar pelo vale da sombra da morte, não temerei mal algum, porque tu estás comigo; tua vara e teu cajado me consolam.'),
(25, 18, 'Salmos', 23, 6, 'Certamente o bem e a bondade me seguirão todos os dias de minha vida; e habitarei na casa do SENHOR por muitos e muitos dias.'),
(26, 18, 'Salmos', 27, 1, 'O SENHOR é minha luz e minha salvação; a quem temerei? O SENHOR é a força da minha vida; de quem terei medo?'),
(27, 18, 'Salmos', 27, 14, 'Espera no SENHOR, esforça-te, e ele fortalecerá o teu coração; espera pois ao SENHOR.'),
(28, 18, 'Salmos', 28, 7, 'O SENHOR é a minha força e meu escudo; meu coração confiou nele, e foi socorrido; por isso meu coração salta de alegria; e com meu canto eu o louvarei.'),
(29, 18, 'Salmos', 30, 5, 'Porque sua ira dura por um momento; mas seu favor dura por toda a vida; o choro fica pela noite, mas a alegria vem pela manhã.'),
(30, 18, 'Salmos', 31, 24, 'Sede fortes, e ele fortalecerá vosso coração, todos vós que esperais no SENHOR.'),
(31, 18, 'Salmos', 32, 8, 'Eu te instruirei, e de ensinarei o caminho que deves seguir; eu te aconselharei, e porei meus olhos em ti.'),
(32, 18, 'Salmos', 33, 12, 'Bem-aventurada é a nação em que seu Deus é o SENHOR; o povo que ele escolheu para si por herança.'),
(33, 18, 'Salmos', 34, 1, 'Salmo de Davi, quando ele mudou seu comportamento perante Abimeleque, que o expulsou, e ele foi embora: Louvarei ao SENHOR em todo tempo; haverá louvor a ele continuamente em minha boca.'),
(34, 18, 'Salmos', 34, 4, 'Busquei ao SENHOR. Ele me respondeu, e me livrou de todos os meus temores.'),
(35, 18, 'Salmos', 34, 8, 'Experimentai, e vede que o SENHOR é bom; bem-aventurado é o homem que confia nele.'),
(36, 18, 'Salmos', 34, 18, 'O SENHOR está perto daqueles que estão com o coração partido, e sava os aflitos de espírito.'),
(37, 18, 'Salmos', 37, 4, 'E agrada-te no SENHOR; e ele te dará os pedidos de teu coração.'),
(38, 18, 'Salmos', 37, 5, 'Conduz teu caminho ao SENHOR, e confia nele; e ele lhe fará o bem.'),
(39, 18, 'Salmos', 37, 7, 'Descansa-te no SENHOR, e espera por ele; não te irrites contra aquele cujo caminho prospera, nem com o homem que planeja maldades.'),
(40, 18, 'Salmos', 40, 1, 'Esperei com esperança no SENHOR, e ele se inclinou a mim, e ouviu o meu clamor.'),
(41, 18, 'Salmos', 42, 11, 'Por que estás abatida, minha alma? E por que te inquietas em mim? Espera em Deus; porque eu ainda o louvarei; ele é a minha salvação e o meu Deus.'),
(42, 18, 'Salmos', 46, 1, 'Deus é nosso refúgio e força; socorro oportuno nas angústias.'),
(43, 18, 'Salmos', 46, 10, 'Ficai quietos, e sabei que eu sou Deus; eu serei exaltado entre as nações; serei exaltado sobre a terra.'),
(44, 18, 'Salmos', 51, 10, 'Cria em mim um coração puro, ó Deus; e renova um espírito firme em meu interior.'),
(45, 18, 'Salmos', 55, 22, 'Entrega tuas preocupações ao SENHOR, e ele te sustentará; ele não permitirá que o justo fique caído para sempre.'),
(46, 18, 'Salmos', 56, 3, 'No dia em que eu tiver medo, eu confiarei em ti.'),
(47, 18, 'Salmos', 62, 1, 'Certamente minha alma se aquieta por causa de Deus; dele vem minha salvação.'),
(48, 18, 'Salmos', 63, 1, 'Deus, tu és meu Deus. Eu te busco ao amanhecer; minha alma tem sede de ti, minha carne muito te deseja, em terra seca, cansativa, sem águas.'),
(49, 18, 'Salmos', 73, 26, 'Minha carne e meu coração desfalecem; porém Deus será a rocha do meu coração e minha porção para sempre.'),
(50, 18, 'Salmos', 84, 10, 'Porque melhor é um dia nos teus pátios, do que mil fora. Prefiro estar à porta da casa do meu Deus, a morar nas tendas dos perversos.'),
(51, 18, 'Salmos', 84, 11, 'Porque o SENHOR Deus é sol e escudo; o SENHOR concederá graça e honra; ele não negará o bem aos que andam em integridade.'),
(52, 18, 'Salmos', 86, 5, 'Pois tu, Senhor, és bom, perdoador, e grande em bondade para todos os que clamam a ti.'),
(53, 18, 'Salmos', 90, 12, 'Ensina -nos a contar nossos dias de tal maneira que alcancemos um coração sábio.'),
(54, 18, 'Salmos', 91, 1, 'Aquele que mora no esconderijo do Altíssimo, à sombra do Todo-Poderoso habitará.'),
(55, 18, 'Salmos', 91, 2, 'Direi ao SENHOR: Tu és meu refúgio e minha fortaleza; Deus meu, em quem confio.'),
(56, 18, 'Salmos', 91, 11, 'Porque ele ordenou aos anjos quanto a ti, para que guardem todos os teus caminhos.'),
(57, 18, 'Salmos', 95, 1, 'Vinde, cantemos alegres ao SENHOR; gritemos de alegria à rocha de nossa salvação.'),
(58, 18, 'Salmos', 96, 1, 'Cantai ao SENHOR uma nova canção; cantai ao SENHOR toda a terra.'),
(59, 18, 'Salmos', 100, 1, 'Gritai de alegria ao SENHOR toda a terra!'),
(60, 18, 'Salmos', 100, 2, 'Servi ao SENHOR com alegria; vinde com alegre canto perante sua presença.'),
(61, 18, 'Salmos', 100, 4, 'Entrai pelas portas dele com agradecimento, por seus pátios com canto de louvor; agradecei a ele, e bendizei o seu nome.'),
(62, 18, 'Salmos', 100, 5, 'Porque o SENHOR é bom, sua bondade dura para sempre; e a fidelidade dele continua de geração após geração.'),
(63, 18, 'Salmos', 103, 1, 'Louva ao SENHOR, ó minha alma; e que todo o meu interior louve ao seu santo nome.'),
(64, 18, 'Salmos', 103, 2, 'Louva ao SENHOR, ó minha alma; e não te esqueças de nenhum dos benefícios dele;'),
(65, 18, 'Salmos', 103, 8, 'Misericordioso e piedoso é o SENHOR, que demora para se irar, e é grande em bondade.'),
(66, 18, 'Salmos', 103, 12, 'Assim como o oriente está longe do ocidente, assim também ele tira para longe de nós nossas transgressões.'),
(67, 18, 'Salmos', 107, 1, 'Agradecei ao SENHOR, porque ele é bom; porque sua bondade dura para sempre.'),
(68, 18, 'Salmos', 118, 24, 'Este é o dia em que o SENHOR agiu; alegremos e enchamos de alegria nele.'),
(69, 18, 'Salmos', 119, 11, 'Guardei a tua palavra em meu coração, para eu não pecar contra ti.'),
(70, 18, 'Salmos', 119, 105, 'Nun:Tua palavra é lâmpada para meus pés e luz para meu caminho.'),
(71, 18, 'Salmos', 121, 1, 'Levanto meus olhos aos montes. De onde virá meu socorro?'),
(72, 18, 'Salmos', 121, 2, 'Meu socorro vem do SENHOR, que fez os céus e a terra.'),
(73, 18, 'Salmos', 121, 8, 'O SENHOR guardará tua saída e tua entrada, desde agora e para sempre.'),
(74, 18, 'Salmos', 126, 3, 'Grandes coisas o SENHOR fez para nós; por isso estamos alegres.'),
(75, 18, 'Salmos', 127, 1, 'Se o SENHOR não estiver edificando a casa, em vão trabalham nela seus construtores; se o SENHOR não estiver guardando a cidade, em vão o guarda vigia.'),
(76, 18, 'Salmos', 133, 1, 'Vede como é bom e agradável que irmãos convivam em união!'),
(77, 18, 'Salmos', 136, 1, 'Agradecei ao SENHOR, porque ele é bom, porque sua bondade dura para sempre.'),
(78, 18, 'Salmos', 139, 14, 'Eu te louvarei porque de um jeito assombroso e maravilhoso eu fui feito; maravilhosas são tuas obras; e minha alma sabe muito bem.'),
(79, 18, 'Salmos', 143, 8, 'De madrugada faze com que eu ouça tua bondade, porque em ti confio; faze-me saber o caminho que devo seguir, porque a ti levanto minha alma.'),
(80, 18, 'Salmos', 145, 18, 'O SENHOR está perto de todos os que o chamam; de todos os que clamam a ele sinceramente.'),
(81, 18, 'Salmos', 147, 3, 'Ele sara aos de coração partido, e os cura de suas dores.'),
(82, 18, 'Salmos', 150, 6, 'Tudo quanto tem fôlego, louve ao SENHOR! Aleluia!'),
(83, 19, 'Provérbios', 3, 5, 'Confia no SENHOR com todo o teu coração; e não te apoies em teu próprio entendimento.'),
(84, 19, 'Provérbios', 3, 6, 'Dá reconhecimento a ele em todas os teus caminhos; e ele endireitará tuas veredas.'),
(85, 19, 'Provérbios', 4, 23, 'Acima de tudo o que se deve guardar, guarda o teu coração; porque dele procedem as saídas da vida.'),
(86, 19, 'Provérbios', 16, 3, 'Confia tuas obras ao SENHOR, e teus pensamentos serão firmados.'),
(87, 19, 'Provérbios', 17, 17, 'O amigo ama em todo tempo, e o irmão nasce para ajudar na angústia.'),
(88, 19, 'Provérbios', 18, 10, 'O nome do SENHOR é uma torre forte; o justo correrá até ele, e ficará seguro.'),
(89, 19, 'Provérbios', 22, 6, 'Instrui ao menino em seu caminho, e até quando envelhecer, não se desviará dele.'),
(90, 20, 'Eclesiastes', 3, 1, 'Para todas as coisas há um tempo determinado, e todo propósito abaixo do céu tem seu tempo.'),
(91, 22, 'Isaías', 9, 6, 'Porque um menino nos nasceu, um filho nos foi dado; e o governo está sobre seus ombros; e seu nome se chama Maravilhoso, Conselheiro, Deus Forte, Pai da Eternidade, Príncipe da Paz.'),
(92, 22, 'Isaías', 12, 2, 'Eis que Deus é minha salvação; nele confiarei, e não terei medo; porque minha força e minha canção é o SENHOR DEUS; e ele tem sido minha salvação.'),
(93, 22, 'Isaías', 26, 3, 'Tu guardarás em completa paz aquele que tem firme entendimento, pois ele confia em ti.'),
(94, 22, 'Isaías', 40, 8, 'A erva se seca, as flores caem; porém a palavra do nosso Deus continua firme para sempre.'),
(95, 22, 'Isaías', 40, 29, 'Ele dá força ao cansado, e multiplica as forças daquele que não tem vigor.'),
(96, 22, 'Isaías', 40, 31, 'Mas os que confiam no SENHOR renovarão as forças, subirão com asas como águias; correrão, e não se cansarão; caminharão, e não se fatigarão.'),
(97, 22, 'Isaías', 41, 10, 'Não temas, porque eu estou contigo; não te assombres, porque eu sou teu Deus. Eu te fortaleço, te ajudo, e te sustento com a minha mão direita de justiça.'),
(98, 22, 'Isaías', 41, 13, 'Porque eu, o SENHOR teu Deus, te seguro pela tua mão direita, e te digo: Não temas; eu te ajudo.'),
(99, 22, 'Isaías', 43, 2, 'Quando passares pelas águas, estarei contigo; e ao passares pelos rios, eles não te submergirão; quando passares pelo fogo, não te queimarás, nem a chamas arderão em ti.'),
(100, 22, 'Isaías', 53, 5, 'Porém ele foi ferido por nossas transgressões, e esmagado por nossas perversidades; o castigo que nos traz a paz estava sobre ele, e por suas feridas fomos curados.'),
(101, 22, 'Isaías', 55, 6, 'Buscai ao SENHOR enquanto se pode achar; invocai-o enquanto ele está perto.'),
(102, 22, 'Isaías', 55, 8, 'Pois meus pensamentos não são vossos pensamentos, nem vossos caminhos são meus caminhos, diz o SENHOR.'),
(103, 22, 'Isaías', 55, 9, 'Porque tal como os céus são mais altos que a terra, assim também meus caminhos são mais altos que vossos caminhos, e meus pensamentos mais altos que vossos pensamentos.'),
(104, 23, 'Jeremias', 17, 7, 'Bendito o homem que confia no SENHOR, cuja confiança é o SENHOR;'),
(105, 23, 'Jeremias', 29, 11, 'Porque eu sei os pensamentos que penso quanto a vós, diz o SENHOR, pensamentos de paz, e não de mal, para vos dar um futuro com esperança.'),
(106, 23, 'Jeremias', 29, 13, 'E vós me buscareis e achareis, quando me buscardes de todo o vosso coração.'),
(107, 23, 'Jeremias', 33, 3, 'Clama a mim, e eu te responderei; e te direi coisas grandes e difíceis que tu não conheces.'),
(108, 24, 'Lamentações', 3, 22, 'É pelas bondades do SENHOR que não somos consumidos, porque suas misericórdias não têm fim.'),
(109, 24, 'Lamentações', 3, 23, 'Elas são novas a cada manhã; grande é a tua fidelidade.'),
(110, 32, 'Miqueias', 6, 8, 'Ele já declarou a ti, ó ser humano, o que é bom; e que mais o SENHOR pede de ti, a não ser fazer o que é justo, amar a bondade, e andar humildemente com teu Deus?'),
(111, 34, 'Habacuque', 3, 18, 'Mesmo assim eu me alegrarei no SENHOR, terei prazer no Deus de minha salvação.'),
(112, 34, 'Habacuque', 3, 19, 'DEUS, o Senhor, é minha fortaleza; ele fará meus pés como os das corças, e me fará andar sobre meus lugares altos.(Para o regente, com instrumentos de cordas).'),
(113, 35, 'Sofonias', 3, 17, 'O SENHOR está no meio de ti, guerreiro que salva; ele terá prazer em ti com alegria; ele te aquietará em seu amor, se encherá de alegria por causa de ti com júbilo.'),
(114, 38, 'Malaquias', 3, 10, 'Trazei todos os dízimos à casa do tesouro, para que haja alimento em minha casa; e provai-me nisto, diz o SENHOR dos exércitos, se não vos abrir as janelas dos céu, e derramar sobre vós bênção transbordante.'),
(115, 39, 'Mateus', 5, 8, 'Benditos são os limpos de coração, porque eles verão a Deus.'),
(116, 39, 'Mateus', 5, 9, 'Benditos são os pacíficos, porque eles serão chamados filhos de Deus.'),
(117, 39, 'Mateus', 5, 14, 'Vós sois a luz do mundo; não se pode esconder uma cidade fundada sobre o monte;'),
(118, 39, 'Mateus', 5, 16, 'Assim brilhe vossa luz diante das pessoas, para que vejam vossas boas obras, e glorifiquem ao vosso Pai, que está nos céus.'),
(119, 39, 'Mateus', 6, 33, 'Mas buscai primeiramente o seu Reino e a sua justiça, e todas estas coisas vos serão acrescentadas.'),
(120, 39, 'Mateus', 6, 34, 'Não andeis, pois, ansiosos pelo dia de amanhã, porque o amanhã cuidará de si mesmo. Basta a cada dia o seu mal.'),
(121, 39, 'Mateus', 7, 7, 'Pedi, e vos será dado; buscai, e achareis; batei, e vos será aberto;'),
(122, 39, 'Mateus', 11, 28, 'Vinde a mim todos vós que estais cansados e sobrecarregados, e eu vos farei descansar.'),
(123, 39, 'Mateus', 11, 29, 'Tomai sobre vós o meu jugo e aprendei de mim, porque sou manso e humilde de coração; e encontrareis descanso para as vossas almas.'),
(124, 39, 'Mateus', 18, 20, 'Pois onde dois ou três estiverem reunidos em meu nome, ali eu estou no meio deles.'),
(125, 39, 'Mateus', 22, 37, 'E Jesus lhe respondeu: Amarás ao Senhor teu Deus com todo o teu coração, com toda a tua alma, e com todo o teu entendimento:'),
(126, 39, 'Mateus', 28, 19, 'Portanto ide, fazei discípulos a todas as nações, batizando-os em nome do Pai, do Filho, e do Espírito Santo,'),
(127, 39, 'Mateus', 28, 20, 'ensinando-lhes a guardar todas as coisas que eu vos tenho mandado. E eis que eu estou convosco todos os dias, até o fim dos tempos.'),
(128, 40, 'Marcos', 9, 23, 'E Jesus lhe disse: Se podes? Tudo é possível ao que crê.'),
(129, 40, 'Marcos', 10, 27, 'Porém, olhando Jesus para eles, disse: Para os seres humanos, é impossível; mas para Deus, não; porque para Deus tudo é possível.'),
(130, 40, 'Marcos', 11, 24, 'Portanto eu vos digo que tudo o que pedirdes orando, crede que recebereis, e vós o tereis.'),
(131, 41, 'Lucas', 1, 37, 'Pois para Deus nada será impossível.'),
(132, 41, 'Lucas', 6, 31, 'E como vós quereis que as pessoas vos façam, fazei-lhes vós também da mesma maneira.'),
(133, 42, 'João', 1, 1, 'No princípio era a Palavra, e a Palavra estava junto de Deus, e a Palavra era Deus.'),
(134, 42, 'João', 1, 12, 'Mas a todos quantos o receberam, deu-lhes poder de serem feitos filhos de Deus: aos que creem em seu nome.'),
(135, 42, 'João', 3, 16, 'Porque Deus amou ao mundo de tal maneira, que deu o seu Filho unigênito; para que todo aquele que nele crê não pereça, mas tenha a vida eterna.'),
(136, 42, 'João', 8, 12, 'Falou-lhes pois Jesus outra vez, dizendo: Eu sou a luz do mundo; quem me seguir não andará em trevas, mas terá luz de vida.'),
(137, 42, 'João', 8, 32, 'E conhecereis a verdade, e a verdade vos libertará.'),
(138, 42, 'João', 10, 10, 'O ladrão não vem para outra coisa,a não ser roubar, e matar, e destruir; eu vim para que tenham vida, e a tenham em abundância.'),
(139, 42, 'João', 10, 11, 'Eu sou o bom Pastor; o bom Pastor dá sua vida pelas ovelhas.'),
(140, 42, 'João', 11, 25, 'Disse-lhe Jesus: Eu sou a ressurreição, e a vida; quem crê em mim, ainda que esteja morto, viverá.'),
(141, 42, 'João', 13, 34, 'Um novo mandamento vos dou: que vos ameis uns aos outros; tal como eu vos amei, também ameis vós uns aos outros.'),
(142, 42, 'João', 13, 35, 'Nisto todos conhecerão que sois meus discípulos: se vós tiverdes amor uns aos outros.'),
(143, 42, 'João', 14, 1, 'Não se perturbe vosso coração; credes em Deus, crede também em mim.'),
(144, 42, 'João', 14, 6, 'Jesus lhe disse: Eu sou o caminho, e a verdade, e a vida. Ninguém vem ao Pai, a não ser por mim.'),
(145, 42, 'João', 14, 27, 'A paz vos deixo, minha paz vos dou; vou dá- la a vós, não como o mundo a dá. Não se perturbe vosso coração, nem se atemorize.'),
(146, 42, 'João', 15, 5, 'Eu sou a videira, vós sois os ramos; quem está em mim, e eu nele, esse dá muito fruto; porque sem mim nada podeis fazer.'),
(147, 42, 'João', 15, 13, 'Ninguém tem maior amor que este: que alguém ponha sua vida por seus amigos.'),
(148, 42, 'João', 16, 33, 'Estas coisas tenho vos dito para que tenhais paz em mim; no mundo tereis aflição; mas tende bom ânimo; eu venci o mundo.'),
(149, 43, 'Atos', 1, 8, 'Mas vós recebereis poder do Espírito Santo, que virá sobre vós; e vós sereis minhas testemunhas, tanto em Jerusalém como em toda a Judeia, e Samaria, e até ao último lugar da terra.'),
(150, 43, 'Atos', 16, 31, 'E eles lhe disseram: Crê no Senhor Jesus Cristo, e serás salvo, tu e a tua casa.'),
(151, 44, 'Romanos', 5, 8, 'Mas Deus prova o seu amor por nós através de Cristo haver morrido por nós, quando ainda éramos pecadores.'),
(152, 44, 'Romanos', 6, 23, 'porque o salário do pecado é a morte, mas o dom gratuito de Deus é a vida eterna em Cristo Jesus nosso Senhor.'),
(153, 44, 'Romanos', 8, 1, 'Portanto, agora, nenhuma condenação há para os que estão em Cristo Jesus.'),
(154, 44, 'Romanos', 8, 28, 'E sabemos que todas as coisas juntamente contribuem para o bem daqueles que amam a Deus, dos que são chamados segundo o seu propósito.'),
(155, 44, 'Romanos', 8, 31, 'Então, que diremos acerca dessas coisas? Se Deus é por nós, quem será contra nós?'),
(156, 44, 'Romanos', 8, 37, 'Mas em todas estas coisas somos mais que vencedores, por meio daquele que nos amou.'),
(157, 44, 'Romanos', 10, 9, 'Pois, se com a tua boca declarares que Jesus é Senhor, e em teu coração creres que Deus o ressuscitou dos mortos, serás salvo.'),
(158, 44, 'Romanos', 12, 2, 'E não vos conformeis com a presente era; em vez disso, transformai-vos pela renovação da vossa mentalidade, para que experimenteis qual seja a boa, agradável, e perfeita vontade de Deus.'),
(159, 44, 'Romanos', 12, 12, 'Alegrai-vos na esperança. Sede pacientes na aflição. Perseverai na oração.'),
(160, 44, 'Romanos', 15, 13, 'O Deus da esperança vos encha de toda alegria e paz na fé, para que abundeis em esperança no poder do Espírito Santo.'),
(161, 45, '1 Coríntios', 10, 13, 'Nenhuma tentação vos veio, que não fosse humana; porém Deus é fiel; que não vos deixará tentar mais do que o que podeis, antes com a tentação também dará a saída, para que a possais suportar.'),
(162, 45, '1 Coríntios', 13, 4, 'O amor é paciente, é bondoso; o amor não é invejoso; o amor não é orgulhoso, não é arrogante.'),
(163, 45, '1 Coríntios', 13, 13, 'E agora continuam a fé, a esperança, e o amor, estes três; porém o maior destes é o amor.'),
(164, 45, '1 Coríntios', 15, 58, 'Portanto, meus amados irmãos, sede firmes, imóveis e sempre abundantes na obra do Senhor, sabendo que o vosso trabalho não é vão no Senhor.'),
(165, 45, '1 Coríntios', 16, 14, 'Todas as vossas coisas sejam feitas em amor.'),
(166, 46, '2 Coríntios', 4, 16, 'Por isso não desfalecemos; mas ainda que nosso ser exterior se destrua, todavia o interior se renova a cada dia.'),
(167, 46, '2 Coríntios', 5, 7, '(Pois andamos pela fé, e não pela vista).'),
(168, 46, '2 Coríntios', 5, 17, 'Portanto, se alguém está em Cristo, uma nova criatura é; as coisas velhas já passaram, eis que tudo se fez novo.'),
(169, 46, '2 Coríntios', 9, 7, 'Cada qual faça como propõe em seu coração, não com tristeza, ou por obrigação; porque Deus ama ao que dá com alegria.'),
(170, 46, '2 Coríntios', 12, 9, 'Mas ele me disse: “Minha graça te basta, porque meu poder se aperfeiçoa na fraqueza”. Por isso, com muito prazer, eu me orgulharei nas minhas fraquezas, para que o poder de Cristo habite em mim.'),
(171, 47, 'Gálatas', 2, 20, 'Já estou crucificado com Cristo. Estou vivendo não mais eu, mas Cristo vive em mim; e vivo a minha vida na carne por meio da fé no Filho de Deus, que me amou, e entregou a si mesmo por mim.'),
(172, 47, 'Gálatas', 5, 22, 'Mas o fruto do Espírito é: amor, alegria, paz, paciência, benignidade, bondade, fidelidade,'),
(173, 47, 'Gálatas', 6, 9, 'Porém não cansemos de fazer o bem, pois no tempo devido colheremos, se não desistirmos.'),
(174, 48, 'Efésios', 2, 8, 'Porque pela graça sois salvos, por meio da fé; e isto não vem de vós; é dom de Deus;'),
(175, 48, 'Efésios', 3, 20, 'E quanto àquele que é poderoso para fazer tudo muito mais abundantemente do que pedimos ou pensamos, segundo o poder que opera em nós,'),
(176, 48, 'Efésios', 4, 32, 'Em vez disso, sede benignos uns com os outros, misericordiosos, perdoando-vos uns aos outros, como também Deus vos perdoou em Cristo.'),
(177, 48, 'Efésios', 6, 10, 'Por fim, fortalecei-vos no Senhor e na força do seu poder.'),
(178, 49, 'Filipenses', 1, 6, 'E disto tenho certeza: aquele que começou a boa obra em vós irá completá-la até o dia de Cristo Jesus.'),
(179, 49, 'Filipenses', 4, 4, 'Alegrai-vos sempre no Senhor. Volto a dizer: alegrai-vos.'),
(180, 49, 'Filipenses', 4, 6, 'Não estejais ansiosos por coisa alguma; mas em tudo, por meio de orações e súplicas com ações de gratidão, sejam os vossos pedidos conhecidos por Deus;'),
(181, 49, 'Filipenses', 4, 7, 'e a paz de Deus, que excede todo entendimento, guardará os vossos corações e as vossas mentes em Cristo Jesus.'),
(182, 49, 'Filipenses', 4, 8, 'No restante, meus irmãos, tudo o que é verdadeiro, tudo o que é respeitável, tudo o que é justo, tudo o que é puro, tudo o que é amável, tudo o que é de boa fama, se há alguma virtude, e se há algo digno de elogio, nisto pensai.'),
(183, 49, 'Filipenses', 4, 13, 'Posso todas as coisas naquele que me fortalece.'),
(184, 49, 'Filipenses', 4, 19, 'E meu Deus suprirá todas a vossas necessidades segundo as suas riquezas em glória em Cristo Jesus.'),
(185, 50, 'Colossenses', 3, 2, 'Pensai nas coisas de cima, não nas que estão na terra.'),
(186, 50, 'Colossenses', 3, 16, 'A palavra de Cristo habite abundantemente em vós com toda sabedoria, ensinando-vos e advertindo-vos uns aos outros; e cantai a Deus com salmos, hinos, e cânticos espirituais, com graça no vosso coração.'),
(187, 50, 'Colossenses', 3, 23, 'Tudo quanto fizerdes, fazei de coração, como que para o Senhor, e não para as pessoas.'),
(188, 51, '1 Tessalonicenses', 5, 16, 'Alegrai-vos sempre.'),
(189, 51, '1 Tessalonicenses', 5, 17, 'Orai sem cessar.'),
(190, 51, '1 Tessalonicenses', 5, 18, 'Agradecei em tudo, pois essa é a vontade de Deus em Cristo Jesus para vós mesmos.'),
(191, 54, '2 Timóteo', 1, 7, 'Pois Deus não nos deu espírito de medo; mas sim de força, de amor, e de moderação.'),
(192, 54, '2 Timóteo', 3, 16, 'Toda a Escritura é divinamente inspirada e proveitosa para ensinar, para mostrar o erro, para corrigir, e para instruir na justiça;'),
(193, 57, 'Hebreus', 4, 16, 'Portanto, acheguemo-nos com confiança ao trono da graça, para que possamos receber misericórdia e encontrar graça para sermos socorridos no tempo adequado.'),
(194, 57, 'Hebreus', 10, 23, 'mantenhamos firme a esperança que declararmos ter, sem abalo algum, pois aquele que prometeu é fiel;'),
(195, 57, 'Hebreus', 11, 1, 'Ora, a fé é a certeza das coisas que se esperam, e a prova das coisas que não se veem.'),
(196, 57, 'Hebreus', 11, 6, 'Ora, sem fé é impossível agradar a Deus. Pois é necessário que aquele que se aproxima de Deus creia que ele existe, e que ele é recompensador dos que o buscam.'),
(197, 57, 'Hebreus', 12, 1, 'Portanto nós também, posto que estamos rodeados por uma tão grande nuvem de testemunhas, deixemos toda sobrecarga, e o pecado envolvente, e corramos com paciência a corrida que nos está proposta,'),
(198, 57, 'Hebreus', 12, 2, 'olhando para Jesus, Autor e aperfeiçoador da fé. Ele, pela alegria que lhe estava proposta, suportou a cruz, desprezando a humilhação, e se assentou à direita do trono de Deus.'),
(199, 57, 'Hebreus', 13, 5, 'A vossa maneira de viver seja sem ganância, contentando-vos com as coisas que tendes. Pois ele disse: Não te deixarei, nem te desampararei.'),
(200, 57, 'Hebreus', 13, 8, 'Jesus Cristo é o mesmo ontem, hoje, e eternamente.'),
(201, 58, 'Tiago', 1, 5, 'Se algum de vós tem falta de sabedoria, peça a Deus, que concede generosamente a todos sem repreender, e lhe será dada.'),
(202, 58, 'Tiago', 1, 17, 'Toda boa dádiva e todo dom perfeito vem do alto, e desce do Pai das luzes, em quem não há mudança nem sombra de variação.'),
(203, 58, 'Tiago', 4, 8, 'Aproximai-vos de Deus, e ele se aproximará de vós. Limpai as vossas mãos, pecadores, e vós de dupla mentalidade, purificai os vossos corações.'),
(204, 59, '1 Pedro', 5, 7, 'lançando sobre ele toda a vossa ansiedade; porque ele tem cuidado de vós.'),
(205, 60, '2 Pedro', 3, 9, 'O Senhor não é tardio em sua promessa (como alguns a consideram tardia); mas ele é paciente para conosco, não querendo que alguns pereçam, mas sim que todos venham ao arrependimento.'),
(206, 61, '1 João', 1, 9, 'Se confessarmos nossos pecados, ele é fiel e justo para nos perdoar os pecados e nos purificar de toda injustiça.'),
(207, 61, '1 João', 4, 8, 'Aquele que não ama não conhece a Deus, porque Deus é amor.'),
(208, 61, '1 João', 4, 18, 'No amor não há medo; pelo contrário, o perfeito amor expulsa o medo; pois o medo envolve castigo; e o que teme não está aperfeiçoado em amor.'),
(209, 61, '1 João', 4, 19, 'Nós amamos, porque ele nos amou primeiro.'),
(210, 65, 'Apocalipse', 3, 20, 'Eis que eu estou à porta, e bato; se alguém ouvir a minha voz, e abrir a porta, entrarei até ele, e cearei com ele, e ele comigo.'),
(211, 65, 'Apocalipse', 21, 4, 'E Deus limpará toda lágrima dos olhos deles; e não haverá mais morte, nem pranto, nem clamor, nem mais haverá dor; porque as primeiras coisas já passaram.'),
(212, 18, 'Salmos', 4, 3, 'Sabei pois, que o SENHOR separou para si aquele que é fiel; o SENHOR ouvirá, quando a ele eu clamar.'),
(213, 18, 'Salmos', 5, 12, 'Porque tu, SENHOR, abençoarás ao justo; como com um escudo tu o rodearás com tua bondade.'),
(214, 18, 'Salmos', 6, 2, 'Tem misericórdia de mim, SENHOR; porque eu estou enfraquecido; cura-me, SENHOR, porque meus ossos estão afligidos.'),
(215, 18, 'Salmos', 7, 1, 'SENHOR, meu Deus, em ti confio; salva-me de todos os que me perseguem, e livra-me.'),
(216, 18, 'Salmos', 7, 10, 'Meu escudo pertence a Deus, que salva os corretos de coração.'),
(217, 18, 'Salmos', 7, 17, 'Eu louvarei ao SENHOR conforme sua justiça; cantarei ao nome do SENHOR, o Altíssimo.'),
(218, 18, 'Salmos', 9, 1, 'Louvarei a ti, SENHOR com todo o meu coração; contarei todas as tuas maravilhas.'),
(219, 18, 'Salmos', 9, 2, 'Em ti eu ficarei contente e saltarei de alegria; cantarei a teu nome, ó Altíssimo.'),
(220, 18, 'Salmos', 10, 14, 'Tu estás o vendo; porque tu olhas para o trabalho e o cansaço, para o entregar em tuas mãos; em ti o pobre põe confiança; tu és o que ajuda ao órfão.'),
(221, 18, 'Salmos', 11, 7, 'Porque o SENHOR é justo, e ama as justiças; seu rosto presta atenção ao que é correto.'),
(222, 18, 'Salmos', 12, 1, 'Salva, SENHOR, porque os bons estão em falta; porque são poucos os fiéis dentre os filhos dos homens.'),
(223, 18, 'Salmos', 12, 7, 'Tu, SENHOR, os guardarás; desta geração os livrarás para sempre.'),
(224, 18, 'Salmos', 16, 2, 'Tu, minha alma, disseste ao SENHOR: Tu és meu Senhor; minha bondade não chega até ti.'),
(225, 18, 'Salmos', 16, 7, 'Eu louvarei ao SENHOR, que me aconselhou; até de noite meus sentimentos me ensinam.'),
(226, 18, 'Salmos', 18, 25, 'Com o bondoso tu te mostras bondoso; e com o homem fiel tu te mostras fiel.'),
(227, 18, 'Salmos', 20, 5, 'Nós alegraremos muito por tua salvação, e no nome do nosso Deus levantaremos bandeiras; que o SENHOR cumpra todos os teus pedidos.'),
(228, 18, 'Salmos', 20, 6, 'Agora eu sei que o SENHOR salva a seu ungido; desde os céus de sua santidade ele lhe responderá, com o poder salvador de sua mão direita.'),
(229, 18, 'Salmos', 20, 7, 'Alguns confiam em carruagens, e outros em cavalos; mas nós nos lembraremos do nome do SENHOR nosso Deus.'),
(230, 18, 'Salmos', 21, 1, 'SENHOR, em tua força o rei se alegra; e como ele fica contente com tua salvação!'),
(231, 18, 'Salmos', 21, 5, 'Grande é a honra dele por tua salvação; honra e majestade tu lhe concedeste.'),
(232, 18, 'Salmos', 21, 6, 'Porque tu o pões em bênçãos para sempre; tu fazes abundante a alegria dele com tua face.'),
(233, 18, 'Salmos', 21, 7, 'Porque o rei confia no SENHOR; e ele nunca se abalará com a bondade do Altíssimo.'),
(234, 18, 'Salmos', 21, 13, 'Exalta-te, SENHOR, em tua força; cantaremos e louvaremos o teu poder.'),
(235, 18, 'Salmos', 22, 4, 'Nossos pais confiaram em ti; eles confiaram, e tu os livraste.'),
(236, 18, 'Salmos', 22, 25, 'Meu louvor será para ti na grande congregação; eu pagarei meus juramentos perante os que o temem.'),
(237, 18, 'Salmos', 25, 5, 'Guia-me em tua verdade, e ensina-me; porque tu és o Deus de minha salvação; eu espero por ti o dia todo.'),
(238, 18, 'Salmos', 25, 6, 'Lembra-te, SENHOR, de tuas misericórdias e de tuas bondades; porque elas são desde a eternidade.'),
(239, 18, 'Salmos', 25, 10, 'Todos os caminhos do SENHOR são bondade e verdade, para aqueles que guardam seu pacto e seus testemunhos.'),
(240, 18, 'Salmos', 25, 11, 'Pelo teu nome, SENHOR, perdoa a minha maldade, porque ela é grande.'),
(241, 18, 'Salmos', 26, 3, 'Porque tua bondade está diante dos meus olhos; e eu ando em tua verdade.'),
(242, 18, 'Salmos', 26, 12, 'Meu pé está em um caminho plano; louvarei ao SENHOR nas congregações.'),
(243, 18, 'Salmos', 27, 13, 'Se eu não tivesse crido que veria a bondade do SENHOR na terra dos viventes, certamente já teria perecido.'),
(244, 18, 'Salmos', 28, 6, 'Bendito seja o SENHOR, porque ele ouviu a voz de minhas súplicas.'),
(245, 18, 'Salmos', 28, 9, 'Salva a teu povo, e abençoa a tua herança; e apascenta-os, e levanta-os para sempre.'),
(246, 18, 'Salmos', 30, 11, 'Tu tornaste meu pranto em dança; tu desamarraste o meu saco de lamentação, e me envolveste de alegria.'),
(247, 18, 'Salmos', 30, 12, 'Por isso a minha glória cantará para ti, e não se calará; SENHOR, Deus meu, para sempre eu te louvarei.'),
(248, 18, 'Salmos', 31, 2, 'Inclina a mim os teus ouvidos, faze-me escapar depressa do perigo; sê tu por minha rocha firme, por casa fortíssima, para me salvar.'),
(249, 18, 'Salmos', 31, 3, 'Porque tu és minha rocha e minha fortaleza; guia-me e conduz-me por causa do teu nome.'),
(250, 18, 'Salmos', 31, 7, 'Em tua bondade eu me alegrarei e ficarei cheio de alegria, porque tu viste minha situação miserável; tu reconheceste as angústias de minha alma.'),
(251, 18, 'Salmos', 31, 16, 'Faz brilhar o teu rosto sobre teu servo; salva-me por tua bondade.'),
(252, 18, 'Salmos', 31, 21, 'Bendito seja o SENHOR, pois ele fez maravilhosa sua bondade para comigo, como uma cidade segura.'),
(253, 18, 'Salmos', 31, 23, 'Amai ao SENHOR, todos vós santos dele; o SENHOR guarda aos fiéis, e retribui abundantemente ao que usa de arrogância.'),
(254, 18, 'Salmos', 32, 11, 'Alegrai-vos no SENHOR, e enchei de alegria vós justos, e cantai alegremente todos os corretos de coração.'),
(255, 18, 'Salmos', 33, 1, 'Cantai ao SENHOR, vós que sois justos; aos corretos convém louvar.'),
(256, 18, 'Salmos', 33, 2, 'Louvai ao SENHOR com harpa; cantai a ele com alaúde e instrumento de dez cordas.'),
(257, 18, 'Salmos', 33, 3, 'Cantai-lhe uma canção nova; tocai instrumento bem com alegria.'),
(258, 18, 'Salmos', 33, 18, 'Eis que os olhos do SENHOR estão sobre aqueles que o temem, sobre os que esperam pela sua bondade.'),
(259, 18, 'Salmos', 33, 20, 'Nossa alma espera no SENHOR; ele é nossa socorro e nosso escudo.'),
(260, 18, 'Salmos', 33, 21, 'Porque nele nosso coração se alegra, porque confiamos no nome de sua santidade.'),
(261, 18, 'Salmos', 34, 2, 'Minha alma se orgulhará no SENHOR; os humildes ouvirão, e se alegrarão.'),
(262, 18, 'Salmos', 34, 13, 'Guarda a tua língua do mal, e os teus lábios de falar falsidade.'),
(263, 18, 'Salmos', 35, 2, 'Pega os teus pequeno e grande escudos, e levanta-te em meu socorro.'),
(264, 18, 'Salmos', 35, 20, 'Porque eles não falam de paz; mas sim, planejam falsidades contra os pacíficos da terra.'),
(265, 18, 'Salmos', 36, 5, 'SENHOR, tua bondade alcança os céus, e tua fidelidade chega até as mais altas nuvens.'),
(266, 18, 'Salmos', 37, 3, 'Confia no SENHOR, e faze o bem; habita a terra, e te alimentarás em segurança.'),
(267, 18, 'Salmos', 37, 37, 'Olha ao sincero, e vê o correto; porque o fim de tal homem é a paz.'),
(268, 18, 'Salmos', 40, 10, 'Eu não escondo tua justiça no meio de meu coração; eu declaro tua fidelidade e tua salvação; não escondo tua bondade e tua verdade na grande congregação.'),
(269, 18, 'Salmos', 40, 13, 'Seja agradável para ti, SENHOR, tu me livrares; SENHOR, apressa-te ao meu socorro.'),
(270, 18, 'Salmos', 41, 13, 'Bendito seja o SENHOR, Deus de Israel, para todo o sempre! Amém e Amém!'),
(271, 18, 'Salmos', 44, 26, 'Levanta-te para nosso socorro; e resgata-nos por tua bondade.'),
(272, 18, 'Salmos', 45, 2, 'Tu és o mais belo dos filhos dos homens; graça foi derramada em teus lábios, por isso Deus te bendisse para sempre.'),
(273, 18, 'Salmos', 45, 8, 'Todos as tuas roupas cheiram a mirra, aloés e cássia; alegram-te desde os palácios de marfim.'),
(274, 18, 'Salmos', 45, 15, 'Serão trazidas com alegria e grande satisfação; entrarão no palácio do Rei.'),
(275, 18, 'Salmos', 45, 17, 'Farei memória de teu nome em toda geração após geração; por isso os povos te louvarão para todo o sempre.'),
(276, 18, 'Salmos', 46, 4, 'Há um rio cujos ribeiros alegram a cidade de Deus, o santuário das habitações do Altíssimo.'),
(277, 18, 'Salmos', 47, 1, 'Vós todos os povos, batei palmas; clamai a Deus com voz de alegria.'),
(278, 18, 'Salmos', 47, 5, 'Deus sobe com gritos de alegria; o SENHOR, com voz de trombeta.'),
(279, 18, 'Salmos', 47, 6, 'Cantai louvores a Deus, cantai; cantai louvores ao nosso Rei, cantai.'),
(280, 18, 'Salmos', 47, 7, 'Porque Deus é o Rei de toda a terra; cantai louvores com entendimento.'),
(281, 18, 'Salmos', 48, 2, 'Belo de se ver e alegria de toda a terra é o monte de Sião, nas terras do norte; a cidade do grande Rei.'),
(282, 18, 'Salmos', 48, 3, 'Deus está em seus palácios, e é conhecido como alto refúgio.'),
(283, 18, 'Salmos', 48, 10, 'Conforme o teu nome, ó Deus, assim é o louvor a ti, até os confins da terra; tua mão direita está cheia de justiça.'),
(284, 18, 'Salmos', 50, 14, 'Oferece a Deus sacrifício de louvor, e paga ao Altíssimo os teus votos.'),
(285, 18, 'Salmos', 50, 23, 'Quem oferece sacrifício de louvor me glorificará, e ao que cuida de seu caminho, eu lhe mostrarei a salvação de Deus.'),
(286, 18, 'Salmos', 51, 8, 'Faça-me ouvir alegria e contentamento, e meus ossos, que tu quebraste, se alegrarão.'),
(287, 18, 'Salmos', 51, 12, 'Restaura a alegria de tua salvação, e que tu me sustentes com um espírito de boa vontade.'),
(288, 18, 'Salmos', 51, 15, 'Abre, Senhor, os meus lábios, e minha boca anunciará louvor a ti.'),
(289, 18, 'Salmos', 52, 9, 'Eu te louvarei para sempre, por causa do que fizeste; e terei esperança em teu nome, porque tu és bom perante teus santos.'),
(290, 18, 'Salmos', 54, 6, 'De boa vontade eu te oferecerei sacrifícios; louvarei o teu nome, SENHOR, porque é bom.'),
(291, 18, 'Salmos', 55, 20, 'Meu antigo amigo se voltou contra os que tinham paz com ele, e violou seu pacto.'),
(292, 18, 'Salmos', 56, 10, 'Por causa de Deus eu louvarei sua palavra; por causa do SENHOR eu louvarei sua palavra.'),
(293, 18, 'Salmos', 57, 7, 'Firme está meu coração, ó Deus; meu coração está firme; eu cantarei, e louvarei com músicas.'),
(294, 18, 'Salmos', 57, 9, 'Eu te louvarei entre os povos, Senhor; cantarei louvores a ti entre as nações.'),
(295, 18, 'Salmos', 59, 9, 'Por causa de sua força, eu te aguardarei; porque Deus é o meu refúgio.'),
(296, 18, 'Salmos', 59, 17, 'Cantarei louvores a ti, que és minha força; porque Deus é o meu refúgio, ó Deus de bondade para comigo.'),
(297, 18, 'Salmos', 60, 11, 'Dá-nos socorro para a angústia; porque a salvação de origem humana é inútil.'),
(298, 18, 'Salmos', 62, 2, 'Certamente ele é minha rocha, minha salvação e meu refúgio; não serei muito abalado.'),
(299, 18, 'Salmos', 62, 5, 'Tu, porém, ó minha alma, aquieta-te em Deus; porque ele é minha esperança.'),
(300, 18, 'Salmos', 62, 6, 'Certamente ele é minha rocha, minha salvação e meu refúgio; não me abalarei.'),
(301, 18, 'Salmos', 62, 7, 'Em Deus está minha salvação e minha glória; em Deus está minha força e meu refúgio.'),
(302, 18, 'Salmos', 63, 3, 'Porque tua bondade é melhor que a vida; meus lábios te louvarão.'),
(303, 18, 'Salmos', 63, 7, 'Porque tu tens sido meu socorro; e à sombra de tuas asas cantarei de alegria.'),
(304, 18, 'Salmos', 65, 5, 'Tu nos responderá de forma justa por meio de coisas temíveis. O Deus de nossa salvação é a confiança de todos os limites da terra, e dos lugares mais distantes do mar.'),
(305, 18, 'Salmos', 65, 8, 'Até os que habitam nos lugares mais distantes temem teus sinais; tu fazes alegres o nascer e o pôr do sol.'),
(306, 18, 'Salmos', 65, 10, 'Enche seus regos de águas,fazendo-as descer em suas margens; com muita chuva a amoleces, e abençoas o que dela brota.'),
(307, 18, 'Salmos', 65, 11, 'Coroas o ano com tua bondade; e teus caminhos transbordam fartura.'),
(308, 18, 'Salmos', 66, 2, 'Cantai a glória do nome dele; reconhecei a glória de seu louvor.'),
(309, 18, 'Salmos', 66, 20, 'Bendito seja Deus, que não ignorou minha oração, nem sua bondade se desviou de mim.'),
(310, 18, 'Salmos', 68, 10, 'Nela o teu rebanho habitou; por tua bondade, Deus, sustentaste ao miserável.'),
(311, 18, 'Salmos', 68, 26, 'Bendizei a Deus nas congregações; bendizei ao SENHOR, desde a fonte de Israel.'),
(312, 18, 'Salmos', 69, 1, 'Salva-me, ó Deus, porque as águas têm entrado e encoberto a minha alma.'),
(313, 18, 'Salmos', 69, 16, 'Responde-me, SENHOR; pois boa é tua bondade; olha para mim conforme tua piedade.'),
(314, 18, 'Salmos', 69, 30, 'Louvarei o nome de Deus com cântico; e o engrandecerei com agradecimentos.'),
(315, 18, 'Salmos', 70, 5, 'Eu, porém, estou miserável e necessitado; ó Deus, apressa-te a mim; tu és meu socorro e meu libertador; não demores, SENHOR.'),
(316, 18, 'Salmos', 71, 2, 'Resgata-me e livra-me por tua justiça; inclina a mim teus ouvidos, e salva-me.'),
(317, 18, 'Salmos', 71, 7, 'Para muitos fui como prodígio, porém tu és meu forte refúgio.'),
(318, 18, 'Salmos', 71, 8, 'Minha boca seja cheia de louvores a ti por tua glória o dia todo.'),
(319, 18, 'Salmos', 71, 15, 'Minha boca contará tua justiça, e tua salvação o dia todo, ainda que eu não saiba sua medida.'),
(320, 18, 'Salmos', 71, 22, 'Eu também te louvarei com instrumento de cordas pela tua fidelidade, ó meu Deus; cantarei a ti com harpa, ó Santo de Israel.'),
(321, 18, 'Salmos', 71, 23, 'Meus lábios terão muita alegria, porque cantarei a ti; e também se alegrará a minha alma, que tu tens resgatado.'),
(322, 18, 'Salmos', 72, 7, 'Em seus dias o justo florescerá, e haverá abundância de paz, até que não haja mais a lua.'),
(323, 18, 'Salmos', 73, 21, 'Porque meu coração tem se amargurado, e meus rins têm sentido dolorosas picadas.'),
(324, 18, 'Salmos', 74, 12, 'Deus é o meu Rei desde a antiguidade; ele opera salvação no meio da terra.'),
(325, 18, 'Salmos', 75, 1, 'Louvamos a ti, ó Deus; louvamos, e perto está o teu nome; são anunciadas as tuas maravilhas.'),
(326, 18, 'Salmos', 78, 4, 'Nós não os encobriremos a seus filhos, contaremos à próxima geração sobre os louvores do SENHOR, o seu poder, e suas maravilhas que ele fez.'),
(327, 18, 'Salmos', 84, 12, 'Ó SENHOR dos exércitos, bem-aventurado é o homem que confia em ti!'),
(328, 18, 'Salmos', 85, 8, 'Escutarei o que o Deus, o SENHOR, falar, pois ele falará de paz ao seu povo, e aos seus santos, contanto que não voltem à loucura.'),
(329, 18, 'Salmos', 85, 9, 'Certamente sua salvação está perto daqueles que o temem, para que a glória habite em nossa terra.'),
(330, 18, 'Salmos', 86, 2, 'Guarda minha alma, porque eu sou dedicado a ti; ó Deus, salva o teu servo, que confia em ti.'),
(331, 18, 'Salmos', 86, 3, 'Tem misericórdia de mim, SENHOR, porque clamo a ti o dia todo.'),
(332, 18, 'Salmos', 86, 4, 'Alegra a alma de teu servo; porque a ti, Senhor, levanto a minha alma.'),
(333, 18, 'Salmos', 89, 15, 'Bem-aventurado é o povo que entende o grito de alegria; ó SENHOR, eles andarão na luz de tua face.'),
(334, 18, 'Salmos', 89, 16, 'Em teu nome se alegrarão o dia todo, e em tua justiça serão exaltados.'),
(335, 18, 'Salmos', 89, 28, 'Manterei minha bondade para com ele para sempre, e meu pacto com ele será firme.'),
(336, 18, 'Salmos', 90, 14, 'Farta-nos de manhã com tua bondade; e nos alegraremos e seremos cheios de alegria por todos os nossos dias.'),
(337, 18, 'Salmos', 91, 9, 'Porque tu fizeste como morada ao SENHOR: o meu refúgio, o Altíssimo.'),
(338, 18, 'Salmos', 91, 14, 'Por ele ter me amado tanto, eu também o livrarei; em alto retiro eu o porei, porque ele conhece o meu nome.'),
(339, 18, 'Salmos', 91, 16, 'Eu o satisfarei com uma longa vida, e lhe mostrarei a minha salvação.'),
(340, 18, 'Salmos', 92, 2, 'Para anunciar tua bondade pela manhã, e tua fidelidade durante as noites.'),
(341, 18, 'Salmos', 92, 4, 'Porque tu, SENHOR, tens me alegrado com teus feitos; cantarei de alegria pelas obras de tuas mãos.'),
(342, 18, 'Salmos', 96, 2, 'Cantai ao SENHOR, bendizei ao seu nome; anunciai todos os dias sua salvação.'),
(343, 18, 'Salmos', 96, 4, 'Porque o SENHOR é grande e muito digno de louvor; ele é mais temível que todos os deuses.'),
(344, 18, 'Salmos', 96, 11, 'Alegrem-se os céus, e enchei de alegria a terra; faça barulho o mar e sua plenitude.'),
(345, 18, 'Salmos', 97, 12, 'Vós justos, alegrai-vos no SENHOR; e agradecei em memória de sua santidade.'),
(346, 18, 'Salmos', 98, 1, 'Cantai ao SENHOR uma canção nova, porque ele fez maravilhas; sua mão direita e seu santo braço lhe fez ter a salvação.'),
(347, 18, 'Salmos', 98, 6, 'Com trombetas, e som de cornetas, clamai alegremente diante do Rei SENHOR.'),
(348, 18, 'Salmos', 99, 7, 'Na coluna da nuvem ele lhes falava; eles guardavam seus testemunhos e os estatutos que ele tinha lhes dado.'),
(349, 18, 'Salmos', 99, 8, 'Ó SENHOR nosso Deus, tu os respondia; tu lhes foste Deus perdoador, ainda que vingasse as coisas que eles praticavam.'),
(350, 18, 'Salmos', 102, 21, 'Para eles anunciarem o nome do SENHOR em Sião, e seu louvor em Jerusalém.'),
(351, 18, 'Salmos', 103, 11, 'Porque, assim como os céus estão bem mais elevados que a terra, assim também prevalece a bondade dele sobre aqueles que o temem.'),
(352, 18, 'Salmos', 103, 18, 'Sobre os que guardam o seu pacto dele, e sobre os que se lembram de dos mandamentos dele, para os praticarem.'),
(353, 18, 'Salmos', 103, 20, 'Bendizei ao SENHOR, ó anjos dele; vós, fortes valentes, que guardais sua palavra, ao ouvirem a voz de sua palavra.'),
(354, 18, 'Salmos', 103, 21, 'Bendizei ao SENHOR todos os seus exércitos; vós que servis a ele, que fazeis o que lhe agrada.'),
(355, 18, 'Salmos', 103, 22, 'Bendizei ao SENHOR todas as suas obras, em todos os lugares de seu domínio; louva, minha alma, ao SENHOR!'),
(356, 18, 'Salmos', 104, 1, 'Louva, minha alma, ao SENHOR; ó SENHOR meu Deus, tu és grandioso; de majestade e de glória estás vestido.'),
(357, 18, 'Salmos', 104, 34, 'Meus pensamentos lhe serão agradáveis; eu me alegrarei no SENHOR.'),
(358, 18, 'Salmos', 105, 3, 'Tende orgulho de seu santo nome; alegre-se o coração dos que buscam ao SENHOR.'),
(359, 18, 'Salmos', 106, 4, 'Lembra-te de mim, SENHOR, conforme tua boa vontade para com teu povo; concede-me tua salvação.'),
(360, 18, 'Salmos', 106, 5, 'Para eu ver o bem de teus escolhidos; para eu me alegrar com a alegria de teu povo; para eu ter orgulho de tua herança.'),
(361, 18, 'Salmos', 106, 47, 'Salva-nos, SENHOR nosso Deus, e ajunta-nos dentre as nações, para darmos graças ao teu santo nome, e termos orgulho em louvar a ti.'),
(362, 18, 'Salmos', 106, 48, 'Bendito seja o SENHOR, Deus de Israel, desde sempre e para sempre! E todo o povo diga Amém! Aleluia!'),
(363, 18, 'Salmos', 107, 8, 'Agradeçam ao SENHOR por sua bondade, e suas maravilhas perante os filhos dos homens.'),
(364, 18, 'Salmos', 107, 15, 'Agradeçam ao SENHOR pela sua bondade, e suas maravilhas perante os filhos dos homens.'),
(365, 18, 'Salmos', 107, 21, 'Agradeçam ao SENHOR por sua bondade, e suas maravilhas perante os filhos dos homens.'),
(366, 18, 'Salmos', 107, 43, 'Quem é sábio, que preste atenção a estas coisas, e reflita nas bondades do SENHOR.'),
(367, 18, 'Salmos', 108, 4, 'Porque tua bondade é maior que os céus, e tua fidelidade mais alta que as nuvens.'),
(368, 18, 'Salmos', 108, 12, 'Dá-nos ajuda para livrarmos da angústia, porque o socorro humano é inútil.'),
(369, 18, 'Salmos', 109, 17, 'Já que ele amou a maldição, então que ela lhe sobrevenha; e já que ele não quis a bênção, que esta se afaste dele.'),
(370, 18, 'Salmos', 112, 2, 'Sua descendência será poderosa na terra; a geração dos corretos será bendita.'),
(371, 18, 'Salmos', 113, 2, 'Seja o nome do SENHOR bendito, desde agora para todo o sempre.'),
(372, 18, 'Salmos', 113, 3, 'Desde o nascer do sol até o poente, seja louvado o nome do SENHOR.'),
(373, 18, 'Salmos', 115, 1, 'Não a nós, SENHOR; não a nós, mas a teu nome dá glória; por tua bondade, por tua fidelidade.'),
(374, 18, 'Salmos', 115, 8, 'Tornem-se como eles os que os fazem, e todos os que neles confiam.'),
(375, 18, 'Salmos', 115, 10, 'Ó casa de Arão, confiai no SENHOR; ele é sua ajuda e seu escudo.'),
(376, 18, 'Salmos', 115, 11, 'Vós que temeis ao SENHOR, confiai no SENHOR; ele é sua ajuda e seu escudo.'),
(377, 18, 'Salmos', 115, 15, 'Benditos sois vós que pertenceis ao SENHOR, que fez os céus e a terra.'),
(378, 18, 'Salmos', 116, 7, 'Minha alma, volta ao teu descanso, pois o SENHOR tem te tratado bem.'),
(379, 18, 'Salmos', 117, 1, 'Louvai ao SENHOR, todas as nações; celebrai a ele, todos os povos.'),
(380, 18, 'Salmos', 117, 2, 'Porque sua bondade prevaleceu sobre nós, e a fidelidade do SENHOR dura para sempre. Aleluia!'),
(381, 18, 'Salmos', 118, 1, 'Agradecei ao SENHOR, porque ele é bom; pois sua bondade dura para sempre.'),
(382, 18, 'Salmos', 118, 4, 'Digam agora os que temem ao SENHOR, que sua bondade dura para sempre.'),
(383, 18, 'Salmos', 118, 9, 'Melhor é buscar refúgio no SENHOR do que confiar em príncipes.'),
(384, 18, 'Salmos', 118, 15, 'Nas tendas dos justos há voz de alegria e salvação; a mão direita do SENHOR faz proezas.'),
(385, 18, 'Salmos', 118, 19, 'Abri para mim as portas da justiça; entrarei por elas e louvarei ao SENHOR.'),
(386, 18, 'Salmos', 118, 26, 'Bendito aquele que vem no nome do SENHOR; nós vos bendizemos desde a casa do SENHOR.'),
(387, 18, 'Salmos', 118, 28, 'Tu és meu Deus, por isso eu te louvarei. Eu te exaltarei, meu Deus.'),
(388, 18, 'Salmos', 118, 29, 'Agradecei ao SENHOR, porque ele é bom; pois sua bondade dura para sempre.'),
(389, 18, 'Salmos', 119, 4, 'Tu mandaste que teus mandamentos fossem cuidadosamente obedecidos.'),
(390, 18, 'Salmos', 119, 34, 'Dá-me entendimento, e eu guardarei a tua lei, e a obedecerei de todo o meu coração.'),
(391, 18, 'Salmos', 119, 41, 'Vau:E venham sobre mim tuas bondades, SENHOR; e também a tua salvação, segundo tua promessa.'),
(392, 18, 'Salmos', 119, 55, 'De noite tenho me lembrado de teu nome, SENHOR; e tenho guardado tua lei.'),
(393, 18, 'Salmos', 119, 57, 'Hete:O SENHOR é minha porção; eu disse que guardaria tuas palavras.'),
(394, 18, 'Salmos', 119, 60, 'Eu me apressei, e não demorei a guardar os teus mandamentos.'),
(395, 18, 'Salmos', 119, 63, 'Sou companheiro de todos os que te temem, e dos que guardam os teus mandamentos.'),
(396, 18, 'Salmos', 119, 76, 'Seja agora tua bondade para me consolar, segundo a promessa que fizeste a teu servo.'),
(397, 18, 'Salmos', 119, 77, 'Venham tuas misericórdias sobre mim, para que eu viva; pois tua lei é o meu prazer.'),
(398, 18, 'Salmos', 119, 88, 'Vivifica-me conforme tua bondade, então guardarei o testemunho de tua boca.'),
(399, 18, 'Salmos', 119, 90, 'Tua fidelidade dura de geração em geração; tu firmaste a terra, e assim ela permanece.'),
(400, 18, 'Salmos', 119, 111, 'Tomei teus testemunhos por herança para sempre, pois eles são a alegria de meu coração.'),
(401, 18, 'Salmos', 119, 116, 'Sustenta-me conforme a tua promessa, para que eu viva; e não me faças ser humilhado em minha esperança.'),
(402, 18, 'Salmos', 119, 123, 'Meus olhos desfaleceram de esperar por tua salvação, e pela palavra de tua justiça.'),
(403, 18, 'Salmos', 119, 124, 'Age para com teu servo segundo tua bondade, e ensina-me teus estatutos.'),
(404, 18, 'Salmos', 119, 132, 'Olha-me, e tem piedade de mim; conforme teu costume para com os que amam o teu nome.'),
(405, 18, 'Salmos', 119, 134, 'Resgata-me da opressão dos homens; então guardarei teus mandamentos.'),
(406, 18, 'Salmos', 119, 146, 'Clamei a ti; salva-me, e então guardarei os teus testemunhos.'),
(407, 18, 'Salmos', 119, 147, 'Eu me antecedi ao amanhecer, e gritei; e mantive esperança em tua palavra.'),
(408, 18, 'Salmos', 119, 158, 'Eu vi aos enganadores e os detestei, porque eles não guardam tua palavra.'),
(409, 18, 'Salmos', 119, 159, 'Vê, SENHOR, que eu amo teus mandamentos; vivifica-me conforme a tua bondade.'),
(410, 18, 'Salmos', 119, 165, 'Muita paz têm aqueles que amam a tua lei; e para eles não há tropeço.'),
(411, 18, 'Salmos', 119, 166, 'Espero por tua salvação, SENHOR; e pratico teus mandamentos.'),
(412, 18, 'Salmos', 119, 171, 'Meus lábios falarão muitos louvores, pois tu me ensinas teus estatutos.'),
(413, 18, 'Salmos', 124, 8, 'Nosso socorro está no nome do SENHOR, que fez o céu e a terra.'),
(414, 18, 'Salmos', 127, 2, 'Inutilmente levantais de madrugada e descansais tarde, para comerdes o pão de dores; porque assim ele dá sono a quem ele ama.'),
(415, 18, 'Salmos', 129, 7, 'Com que o ceifeiro não enche sua mão, nem o braço daquele que amarra os molhos.'),
(416, 18, 'Salmos', 129, 8, 'Nem também os que passam, dizem: A bênção do SENHOR seja sobre vós; nós vos bendizemos no nome do SENHOR.'),
(417, 18, 'Salmos', 130, 5, 'Mantenho esperança no SENHOR, a minha alma espera; e persisto em sua palavra.'),
(418, 18, 'Salmos', 130, 7, 'Espere, Israel, pelo SENHOR; porque com o SENHOR há bondade, e com ele muito resgate.'),
(419, 18, 'Salmos', 132, 12, 'Se teus filhos guardarem meu pacto e meus testemunhos que eu lhes ensinar, também seus filhos se sentarão sobre teu trono para sempre.'),
(420, 18, 'Salmos', 132, 15, 'Abençoarei seu sustento abundantemente, e fartarei seus necessitados de pão.'),
(421, 18, 'Salmos', 134, 1, 'Bendizei, pois, ao SENHOR, todos vós servos do SENHOR, que prestais serviço à casa do SENHOR durante as noites.'),
(422, 18, 'Salmos', 135, 18, 'Tornem-se como eles os que os fazem, e todos os que confiam neles.'),
(423, 18, 'Salmos', 135, 21, 'Bendito seja o SENHOR desde Sião, ele que habita em Jerusalém. Aleluia!'),
(424, 18, 'Salmos', 136, 2, 'Agradecei ao Deus dos deuses, porque sua bondade dura para sempre.'),
(425, 18, 'Salmos', 136, 3, 'Agradecei ao SENHOR dos senhores; porque sua bondade dura para sempre.'),
(426, 18, 'Salmos', 136, 4, 'Ao que faz grandes maravilhas sozinho por si mesmo; porque sua bondade dura para sempre.'),
(427, 18, 'Salmos', 136, 5, 'Ao que fez os céus com entendimento; porque sua bondade dura para sempre.'),
(428, 18, 'Salmos', 136, 6, 'Ao que estendeu a terra sobre as águas; porque sua bondade dura para sempre.'),
(429, 18, 'Salmos', 136, 7, 'Ao que fez as grandes fontes de luz; porque sua bondade dura para sempre.'),
(430, 18, 'Salmos', 136, 8, 'Ao sol, para governar o dia; porque sua bondade dura para sempre.'),
(431, 18, 'Salmos', 136, 12, 'Com mão forte, e com braço estendido; porque sua bondade dura para sempre.'),
(432, 18, 'Salmos', 136, 16, 'Ao que guiou seu povo pelo deserto; porque sua bondade dura para sempre.'),
(433, 18, 'Salmos', 136, 26, 'Agradecei ao Deus dos céus; porque sua bondade dura para sempre.'),
(434, 18, 'Salmos', 138, 1, 'Louvarei a ti com todo o meu coração; na presença dos deuses cantarei louvores a ti.'),
(435, 18, 'Salmos', 138, 2, 'Eu me prostrarei ao teu santo templo, e louvarei o teu nome por tua bondade e por tua verdade; porque engrandeceste tua palavra e teu nome acima de tudo.'),
(436, 18, 'Salmos', 138, 4, 'Todos os reis da terra louvarão a ti, SENHOR, quando ouvirem as palavras de tua boca.'),
(437, 18, 'Salmos', 142, 4, 'Eu olho à direita, e eis que não há quem me conheça; não há nenhum refúgio para mim; nem ninguém se importava com minha alma.'),
(438, 18, 'Salmos', 142, 5, 'Eu clamo a ti, SENHOR, dizendo: Tu és meu refúgio, e minha porção na terra dos viventes.'),
(439, 18, 'Salmos', 142, 7, 'Tira minha alma da prisão, para que eu louve o teu nome; os justos me rodearão, porque tu me tratarás bem.'),
(440, 18, 'Salmos', 143, 1, 'Ó SENHOR, ouve minha oração; inclina teus ouvidos às minhas súplicas; responde-me segundo tua fidelidade e tua justiça.'),
(441, 18, 'Salmos', 145, 1, 'Eu te exaltarei, meu Deus e Rei; e bendirei teu nome para todo o sempre.'),
(442, 18, 'Salmos', 145, 2, 'Todo dia eu te bendirei, e louvarei teu nome para todo o sempre.'),
(443, 18, 'Salmos', 145, 4, 'Geração após geração louvará tuas obras, e anunciarão tuas proezas.'),
(444, 18, 'Salmos', 145, 7, 'Declararão a lembrança de tua grande bondade; e anunciarão tua justiça alegremente.'),
(445, 18, 'Salmos', 145, 8, 'Piedoso e misericordioso é o SENHOR; ele demora para se irar, e tem grande bondade.'),
(446, 18, 'Salmos', 145, 10, 'Todas as tuas obras louvarão a ti, SENHOR; e teus santos te bendirão.'),
(447, 18, 'Salmos', 146, 2, 'Louvarei ao SENHOR durante toda a minha vida; cantarei louvores a meu Deus enquanto eu existir.'),
(448, 18, 'Salmos', 147, 1, 'Louvai ao SENHOR, porque é bom cantar louvores ao nosso Deus; porque agradável e merecido é o louvor.'),
(449, 18, 'Salmos', 147, 7, 'Cantai ao SENHOR em agradecimento; cantai louvores ao nosso Deus com harpa.'),
(450, 18, 'Salmos', 148, 2, 'Louvai-o todos os seus anjos; louvai-o todos os seus exércitos.'),
(451, 18, 'Salmos', 148, 4, 'Louvai-o, céus dos céus, e as águas que estais sobre os céus.'),
(452, 18, 'Salmos', 148, 5, 'Louvem ao nome do SENHOR; porque pela ordem dele foram criados.'),
(453, 18, 'Salmos', 148, 13, 'Louvem ao nome do SENHOR; pois só o nome dele é exaltado; sua majestade está sobre a terra e o céu.'),
(454, 18, 'Salmos', 149, 3, 'Louvem seu nome com danças; cantai louvores a ele com tamborim e harpa.'),
(455, 18, 'Salmos', 149, 4, 'Porque o SENHOR se agrada de seu povo; ele ornará os mansos com salvação.'),
(456, 18, 'Salmos', 150, 2, 'Louvai-o por suas proezas; louvai-o conforme a imensidão de sua grandeza.'),
(457, 18, 'Salmos', 150, 4, 'Louvai-o com tamborim e flauta; louvai-o com instrumentos de cordas e de sopro.'),
(458, 18, 'Salmos', 150, 5, 'Louvai-o com címbalos bem sonoros; louvai-o com címbalos de sons de alegria.'),
(459, 19, 'Provérbios', 3, 12, 'Porque o SENHOR repreende a quem ele ama, assim como o pai ao filho, a quem ele quer bem.'),
(460, 19, 'Provérbios', 3, 17, 'Seus caminhos são caminhos agradáveis; e todas as suas veredas são paz.'),
(461, 19, 'Provérbios', 3, 21, 'Filho meu, que estes não se afastem de teus olhos; guarda a sabedoria e o bom-senso.'),
(462, 19, 'Provérbios', 3, 26, 'Porque o SENHOR será tua esperança; e ele guardará teus pés para que não sejam presos.'),
(463, 19, 'Provérbios', 3, 29, 'Não planejes o mal contra teu próximo, pois ele mora tendo confiança em ti.'),
(464, 19, 'Provérbios', 3, 34, 'Certamente ele zombará dos zombadores; mas dará graça aos humildes.'),
(465, 19, 'Provérbios', 4, 6, 'Não a abandones, e ela te guardará; ama-a, e ela te conservará.'),
(466, 19, 'Provérbios', 4, 13, 'Toma a correção para si, e não a largues; guarda-a, porque ela é tua vida.'),
(467, 19, 'Provérbios', 4, 21, 'Não as deixes ficarem longe de teus olhos; guarda-as no meio de teu coração.'),
(468, 19, 'Provérbios', 6, 20, 'Filho meu, guarda o mandamento de teu pai; e não abandones a lei de tua mãe.'),
(469, 19, 'Provérbios', 7, 1, 'Filho meu, guarda minhas palavras; e deposita em ti meus mandamentos.'),
(470, 19, 'Provérbios', 7, 2, 'Guarda meus mandamentos, e vive; e minha lei, como as pupilas de teus olhos.'),
(471, 19, 'Provérbios', 7, 18, 'Vem comigo; iremos nos embebedar de paixões até a manhã, e nos alegraremos de amores.'),
(472, 19, 'Provérbios', 8, 17, 'Eu amo os que me amam; e os que me buscam intensamente me acharão.'),
(473, 19, 'Provérbios', 8, 31, 'Alegrando na habitação de sua terra; e concedendo meus agrados aos filhos dos homens.'),
(474, 19, 'Provérbios', 9, 8, 'Não repreendas ao zombador, para que ele não te odeie; repreende ao sábio, e ele te amará.'),
(475, 19, 'Provérbios', 12, 20, 'Há engano no coração dos que tramam o mal; mas os que aconselham a paz têm alegria.'),
(476, 19, 'Provérbios', 13, 3, 'Quem toma cuidado com sua boca preserva sua alma; mas aquele que abre muito seus lábios será arruinado.'),
(477, 19, 'Provérbios', 14, 13, 'Até no riso o coração terá dor, e o fim da alegria é a tristeza.'),
(478, 19, 'Provérbios', 14, 21, 'Quem despreza a seu próximo, peca; mas aquele que demonstra misericórdia aos humildes é bem-aventurado.'),
(479, 19, 'Provérbios', 14, 26, 'No temor ao SENHOR há forte confiança; e será refúgio para seus filhos.'),
(480, 19, 'Provérbios', 16, 6, 'Com misericórdia e fidelidade a perversidade é reconciliada; e com o temor ao SENHOR se desvia do mal.'),
(481, 19, 'Provérbios', 17, 21, 'Quem gera o louco cria sua própria tristeza; e o pai do imprudente não se alegrará.'),
(482, 19, 'Provérbios', 17, 27, 'Quem entende o conhecimento guarda suas palavras; e o homem de bom entendimento é de espírito calmo.'),
(483, 19, 'Provérbios', 19, 8, 'Quem adquire entendimento ama sua alma; quem guarda a prudência encontrará o bem.'),
(484, 19, 'Provérbios', 19, 17, 'Quem faz misericórdia ao pobre empresta ao SENHOR; e ele lhe pagará sua recompensa.'),
(485, 19, 'Provérbios', 21, 15, 'Alegria para o justo é fazer justiça; mas isso é pavor para os que praticam maldade.'),
(486, 19, 'Provérbios', 21, 21, 'Quem segue a justiça e a bondade achará vida, justiça e honra.'),
(487, 19, 'Provérbios', 21, 23, 'Quem guarda sua boca e sua língua guarda sua alma de angústias.'),
(488, 19, 'Provérbios', 22, 9, 'Quem tem olhos bondosos será abençoado, porque deu de seu pão ao pobre.'),
(489, 19, 'Provérbios', 22, 11, 'Quem ama a pureza do coração fala graciosamente com os lábios, e o rei será seu amigo.'),
(490, 19, 'Provérbios', 23, 15, 'Meu filho, se teu coração for sábio, meu coração se alegrará, e eu também.'),
(491, 19, 'Provérbios', 23, 16, 'Meu interior saltará de alegria quando teus lábios falarem coisas corretas.'),
(492, 19, 'Provérbios', 25, 19, 'Confiar num infiel no tempo de angústia é como um dente quebrado ou um pé sem firmeza.'),
(493, 19, 'Provérbios', 27, 1, 'Não te orgulhes do dia de amanhã; porque não sabes o que o dia trará.'),
(494, 19, 'Provérbios', 27, 11, 'Sê sábio, meu filho, e alegra meu coração; para que eu tenha algo a responder para aquele que me desprezar.'),
(495, 19, 'Provérbios', 29, 18, 'Não havendo visão profética, o povo fica confuso; porém o que guarda a lei, ele é bem-aventurado.'),
(496, 19, 'Provérbios', 30, 5, 'Toda palavra de Deus é pura; é escudo para os que nele confiam.'),
(497, 19, 'Provérbios', 31, 31, 'Dai a ela conforme o fruto de suas mãos, e que suas obras a louvem às portas da cidade.'),
(498, 22, 'Isaías', 12, 6, 'Grita e canta de alegria, ó moradora de Sião; porque o Santo de Israel é grande no meio de ti!'),
(499, 22, 'Isaías', 18, 5, 'Porque antes da ceifa, quando a flor já se acabou, e as uvas brotam prestes a amadurecer, então ele podará as vides com a foice e, tendo cortado os ramos, ele os tirará dali.'),
(500, 22, 'Isaías', 22, 3, 'Todos os teus líderes juntamente fugiram; foram presos sem nem usarem o arco; todos os teus que foram achados juntamente foram amarrados, ainda que tenham fugido para longe.'),
(501, 22, 'Isaías', 25, 1, 'Ó SENHOR, tu és meu Deus; eu te exaltarei, e louvarei o teu nome, pois tu tens feito maravilhas, teus conselhos antigos, com fidelidade e verdade.'),
(502, 22, 'Isaías', 26, 2, 'Abri as portas, para que por elas entre a nação justa, que guarda fidelidades.'),
(503, 22, 'Isaías', 26, 12, 'Ó SENHOR, tu nos fornecerá paz; pois todos os nossos feitos tu fizeste por nós.'),
(504, 22, 'Isaías', 27, 5, 'Ou, se quiserem depender de minha força, então façam as pazes comigo, e sejam comigo feitas as pazes.'),
(505, 22, 'Isaías', 31, 5, 'Tal como as aves voam ao redor de seu ninho,assim o SENHOR dos exércitos protegerá a Jerusalém; por sua proteção ele a livrará, e por sua passagem ele a salvará.'),
(506, 22, 'Isaías', 41, 16, 'Tu os padejarás, e o vento os levará; e o redemoinho os espalhará; porém tu te alegrarás no SENHOR, e te orgulharás no Santo de Israel.'),
(507, 22, 'Isaías', 42, 10, 'Cantai ao SENHOR um cântico novo, um louvor a ele desde o limite da terra; vós que navegais pelo mar, e tudo quanto nele há; vós terras do litoral e seus moradores.'),
(508, 22, 'Isaías', 42, 12, 'Deem glória ao SENHOR, e anunciem louvor a ele nas terras do litoral.'),
(509, 22, 'Isaías', 42, 20, 'Tu vês muitas coisas, porém não as guardas; mesmo abrindo os ouvidos, contudo nada ouve.'),
(510, 22, 'Isaías', 45, 8, 'Gotejai vós, céus, de cima, e as nuvens destilem justiça; abra-se a terra, e produza-se salvação, e a justiça juntamente frutifique; eu, o SENHOR, as criei.'),
(511, 22, 'Isaías', 45, 15, 'Verdadeiramente tu és o Deus que se encobre; o Deus de Israel, o Salvador.'),
(512, 22, 'Isaías', 46, 13, 'Eu trago para perto minha justiça, ela não ficará longe; e minha salvação não tardará; mas porei salvação em Sião, a Israel minha glória.'),
(513, 22, 'Isaías', 51, 8, 'Porque a traça os roerá como um vestido; e o verme os comerá com a lã; mas minha justiça durará para sempre, e minha salvação geração após gerações.'),
(514, 22, 'Isaías', 54, 7, 'Por um curto momento te deixei; porém com grandes misericórdias te recolherei.'),
(515, 22, 'Isaías', 54, 10, 'Porque montes se removerão e morros se retirarão, porém minha bondade não se removerá de ti, nem o pacto de minha paz se retirará, diz o SENHOR, que tem compaixão de ti.'),
(516, 22, 'Isaías', 55, 12, 'Porque com alegria saireis, e em paz sereis guiados; os montes e os morros cantarão de alegria perante vossa presença, e todas as árvores do campo baterão palmas.'),
(517, 22, 'Isaías', 56, 2, 'Bem-aventurado o homem que fizer isto, e o filho do homem que permanece nisto; que se guarda para não profanar o sábado, e guarda sua mão para não cometer algum mal.'),
(518, 22, 'Isaías', 57, 19, 'Eu crio os frutos dos lábios; paz, paz para os que estão longe e para os que estão perto,diz o SENHOR, e eu os sararei.'),
(519, 22, 'Isaías', 59, 1, 'Eis que a mão do SENHOR não está encolhida, para que não possa salvar; nem seu ouvido surdo, para não poder ouvir.'),
(520, 22, 'Isaías', 60, 15, 'Em vez de abandonada e odiada, de tal modo que ninguém passava por ti,eu farei de ti uma excelência eterna, alegria de geração após geração.'),
(521, 22, 'Isaías', 62, 1, 'Por Sião eu não me calarei, e por Jerusalém não me aquietarei, enquanto sua justiça não sair como um brilho, e sua salvação como uma tocha acesa.'),
(522, 22, 'Isaías', 62, 7, 'Nem deis descanso a ele, até que ele estabeleça, até que ele ponha a Jerusalém como louvor na terra.'),
(523, 22, 'Isaías', 63, 9, 'Em toda a angústia deles, ele também se angustiou, e o anjo de sua presença os salvou; por seu amor e por sua piedade ele os redimiu; e os tomou, e os carregou em todos os dias antigos.'),
(524, 22, 'Isaías', 63, 14, 'Tal como um animal que desce aos vales, o Espírito do SENHOR lhes deu descanso; assim guiaste a teu povo, para fazeres teu nome ser glorioso.'),
(525, 22, 'Isaías', 65, 16, 'Quem se bendisser na terra, se bendirá no Deus da verdade; e quem jurar na terra, jurará pelo Deus da verdade; porque serão esquecidas as angústias passadas, e porque elas estarão encobertas de diante de meus olhos.'),
(526, 22, 'Isaías', 66, 13, 'Tal como alguém a quem sua mãe consola, assim também eu vos consolarei; e em Jerusalém sereis consolados.'),
(527, 24, 'Lamentações', 3, 32, 'Mesmo que cause aflição, ele também se compadecerá segundo a grandeza de suas misericórdias.'),
(528, 24, 'Lamentações', 4, 3, 'Até os chacais dão o peito para amamentar a seus filhotes; porém a filha de meu povo se tornou cruel, como os avestruzes no deserto.'),
(529, 24, 'Lamentações', 4, 17, 'Quanto a nós, desfaleceram-se nossos olhos esperando por socorro para nós; aguardávamos atentamente uma nação que não podia salvar.'),
(530, 24, 'Lamentações', 5, 5, 'Perseguição sofremos sobre nossos pescoços; estamos cansados, mas não temos descanso.'),
(531, 24, 'Lamentações', 5, 15, 'Acabou a alegria de nosso coração; nossa dança se tornou em luto.'),
(532, 39, 'Mateus', 5, 6, 'Benditos são os que têm fome e sede de justiça, porque eles serão saciados.'),
(533, 39, 'Mateus', 5, 7, 'Benditos são os misericordiosos, porque eles alcançarão misericórdia.'),
(534, 39, 'Mateus', 5, 12, 'Jubilai e alegrai-vos, porque grande é vossa recompensa nos céus; pois assim perseguiram aos profetas que foram antes de vós.'),
(535, 39, 'Mateus', 7, 15, 'Tende cuidado, com os falsos profetas, que vêm a vós com roupa de ovelhas, mas por dentro são lobos vorazes.'),
(536, 39, 'Mateus', 10, 13, 'Se a casa for digna, venha sobre ela a vossa paz; mas se ela não for digna, volte para vós a vossa paz.'),
(537, 39, 'Mateus', 12, 18, 'Eis aqui meu servo a quem escolhi, meu amado em quem minha alma se agrada; sobre ele porei o meu Espírito, e ele anunciará justiça às nações.'),
(538, 39, 'Mateus', 21, 2, 'Ide à aldeia em vossa frente, e logo achareis uma jumenta amarrada, e um jumentinho com ela; desamarra-a, e trazei-os a mim.'),
(539, 39, 'Mateus', 27, 42, 'Salvou outros, a si mesmo não pode salvar. Ele é Rei de Israel, desça agora da cruz, e creremos nele.'),
(540, 40, 'Marcos', 13, 23, 'Vós, porém, tende cuidado; tenho vos dito tudo com antecedência.'),
(541, 41, 'Lucas', 1, 48, 'Porque ele olhou para a humilde condição da sua serva; pois eis que desde agora todas as gerações me chamarão bendita.'),
(542, 41, 'Lucas', 1, 68, 'Bendito seja o Senhor Deus de Israel, porque visitou e redimiu o seu povo.'),
(543, 41, 'Lucas', 2, 52, 'Jesus crescia em sabedoria, em estatura, e em graça para com Deus e as pessoas.'),
(544, 41, 'Lucas', 14, 32, 'Se não puder,estando o outro ainda longe, manda -lhe representantes diplomáticos, e roga pela paz.'),
(545, 41, 'Lucas', 16, 10, 'Quem é fiel no mínimo, também é fiel no muito; e quem é injusto no mínimo, também é injusto no muito.'),
(546, 41, 'Lucas', 17, 33, 'Qualquer que procurar salvar sua vida a perderá; e qualquer que a perder, irá salvá-la.'),
(547, 42, 'João', 4, 22, 'Vós adorais o que não sabeis; nós adoramos o que sabemos, porque a salvação vem dos judeus.'),
(548, 42, 'João', 5, 20, 'Porque o Pai ama ao Filho, e todas as coisas que faz lhe mostra; e maiores obras que estas lhe mostrará, para que vós vos maravilheis.'),
(549, 42, 'João', 6, 27, 'Trabalhai não pela comida que perece, mas sim pela comida que permanece para vida eterna, a qual o Filho do homem vos dará; porque Deus Pai a este selou.'),
(550, 42, 'João', 6, 47, 'Em verdade, em verdade vos digo, que aquele que crê tem vida eterna.'),
(551, 42, 'João', 8, 56, 'Abraão, vosso pai, saltou de alegria por ver o meu dia; ele viu, e se alegrou.'),
(552, 42, 'João', 10, 17, 'Por isso me ama o Pai, porque ponho minha vida para tomá-la de volta.'),
(553, 42, 'João', 11, 3, 'Enviaram pois suas irmãs uma mensagem a ele, dizendo: Senhor, eis que aquele a quem tu amas está doente.'),
(554, 42, 'João', 11, 41, 'Tiraram, pois, a pedra. E Jesus levantou os olhos para cima, e disse: Pai, graças te dou, porque me tens ouvido.'),
(555, 42, 'João', 14, 21, 'Quem tem meus mandamentos, e os guarda, esse é o que me ama; e quem a mim me ama, será amado de meu Pai, e eu o amarei, e a ele me manifestarei.'),
(556, 42, 'João', 14, 24, 'Quem não me ama, não guarda minhas palavras. E a palavra que ouvis não é minha, mas sim do Pai que me enviou.'),
(557, 42, 'João', 16, 24, 'Até agora nada pedistes em meu nome; pedi, e recebereis, para que vossa alegria seja completa.'),
(558, 42, 'João', 17, 23, 'Eu neles, e tu em mim; para que sejam completos em um; e para que o mundo conheça que tu me enviaste, e que tu os amaste, assim como me amaste.'),
(559, 42, 'João', 17, 24, 'Pai, aqueles que tens me dado, quero que onde eu estiver, eles também estejam comigo; para que vejam minha glória, que tens me dado, pois tu me amaste desde antes da fundação do mundo.'),
(560, 44, 'Romanos', 1, 5, 'Por ele recebemos graça e apostolado, para a obediência da fé entre todas as nações, por causa do seu nome.'),
(561, 44, 'Romanos', 5, 2, 'Por meio dele também temos acesso pela fé a esta graça, na qual estamos firmes, e nos alegramos na esperança da glória de Deus.'),
(562, 44, 'Romanos', 12, 10, 'Amai-vos cordialmente uns aos outros com amor de irmãos, preferindo honrar uns aos outros.'),
(563, 44, 'Romanos', 13, 11, 'Além disso, conheceis o tempo, que já é hora de despertardes do sono, porque a salvação está agora mais perto de nós do que quando começamos a crer.'),
(564, 44, 'Romanos', 14, 19, 'Sigamos, pois, as coisas que resultam em paz e edificação de uns aos outros.'),
(565, 45, '1 Coríntios', 1, 3, 'Graça seja convosco, e a paz de Deus nosso Pai, e do Senhor Jesus Cristo.'),
(566, 45, '1 Coríntios', 1, 4, 'Sempre agradeço ao meu Deus por causa de vós, pela graça de Deus, que é dada a vós em Cristo Jesus.'),
(567, 45, '1 Coríntios', 1, 9, 'Deus é fiel, por quem fostes chamados para a comunhão do seu Filho Jesus Cristo, nosso Senhor.'),
(568, 45, '1 Coríntios', 1, 21, 'Porque já que, na sabedoria de Deus, o mundo não conheceu a Deus pela sabedoria, Deus se agradou de salvar aos crentes pela loucura da pregação.'),
(569, 45, '1 Coríntios', 3, 10, 'Segundo a graça de Deus que me foi dada, eu pus como sábio construtor o fundamento; e outro edifica sobre ele; mas olhe cada um como constrói sobre ele.'),
(570, 45, '1 Coríntios', 9, 17, 'Porque se eu faço de boa mente, tenho recompensa; mas se eu fizer de má vontade, a responsabilidade me é confiada.'),
(571, 45, '1 Coríntios', 9, 22, 'Me fiz de fraco para os fracos, para ganhar aos fracos; tudo me fiz para todos, para por todos os meios vir a salvar a alguns.'),
(572, 45, '1 Coríntios', 11, 2, 'Eu vos louvo, irmãos, de que em tudo vos lembrais de mim, e retendes minhas ordens, assim como eu vos entreguei.'),
(573, 45, '1 Coríntios', 14, 1, 'Segui o amor, e desejai com zelo pelos dons espirituais; porém principalmente que profetizeis.'),
(574, 45, '1 Coríntios', 14, 17, 'Porque em verdade tu bem dás graças; mas o outro não é edificado.'),
(575, 45, '1 Coríntios', 14, 33, 'Porque Deus não é de confusão, mas de paz, como em todas as igrejas dos santos.'),
(576, 46, '2 Coríntios', 1, 5, 'Porque assim como os sofrimentos de Cristo são abundantes em nós, assim também por Cristo é abundante nossa consolação.'),
(577, 46, '2 Coríntios', 1, 11, 'Junto do vosso auxílio com oração por nós, a fim de que, pelo favor concedido a nós por causa de muitas pessoas, por muitos sejam dadas graças a Deus por nós.'),
(578, 46, '2 Coríntios', 1, 12, 'Porque nosso orgulho é este: o testemunho de nossa consciência, que com simplicidade e sinceridade de Deus, não com sabedoria carnal, mas com a graça de Deus, nós nos comportamos no mundo, e especialmente convosco.'),
(579, 46, '2 Coríntios', 2, 7, 'De maneira que, ao invés disso, deveis lhe perdoar e consolar, para que ele não seja consumido pela excessiva tristeza.'),
(580, 46, '2 Coríntios', 2, 15, 'Porque para Deus somos o bom cheiro de Cristo, nos que se salvam, e nos que se perdem.'),
(581, 46, '2 Coríntios', 4, 1, 'Por isso, tendo este ministério, segundo a misericórdia que nos foi feita, não desfalecemos.'),
(582, 46, '2 Coríntios', 4, 15, 'Porque todas estas coisas são por causa de vós, para que a graça aumente por meio de muitas pessoas,superabundando os agradecimentos à glória de Deus.'),
(583, 46, '2 Coríntios', 7, 4, 'Muita confiança eu tenho em vós; eu tenho muito orgulho de vós; eu estou cheio de consolação; excedo sobremaneira de alegria em todas as nossas aflições.'),
(584, 46, '2 Coríntios', 8, 4, 'Pedindo-nos com muito entusiasmo que aceitássemos a graça e a comunhão deste serviço para os santos.'),
(585, 46, '2 Coríntios', 8, 8, 'Eu não digo isto como que mandando, mas sim para também, por meio do empenho dos outros, provar a sinceridade de vosso amor.'),
(586, 46, '2 Coríntios', 8, 9, 'Porque já conheceis a graça de nosso Senhor Jesus Cristo, que, sendo rico, por causa de vós se fez pobre; para que com a pobreza dele, vós enriquecêsseis.'),
(587, 46, '2 Coríntios', 9, 12, 'Porque o trabalho deste serviço está suprindo não somente a falta dos santos, mas também se torna abundante em muitas graças a Deus.'),
(588, 46, '2 Coríntios', 10, 12, 'Porque não ousamos a nos classificar ou comparar com alguns que louvam a si mesmos; mas estes tem falta de entendimento ao medirem a si mesmos consigo mesmos, e ao compararem a si mesmos consigo mesmos.'),
(589, 46, '2 Coríntios', 10, 18, 'Porque não é o que louva a si mesmo, mas sim o que louva ao Senhor; esse é o aprovado.'),
(590, 46, '2 Coríntios', 13, 11, 'Quanto às demais coisas, irmãos, alegrai-vos, sede íntegros, consolai-vos, tenhais um mesmo entendimento, vivei em paz; e o Deus de amor e paz será convosco.'),
(591, 47, 'Gálatas', 1, 6, 'Admiro-me de que tão rapidamente desviastes daquele que vos chamou na graça de Cristo, em troca de outro evangelho.'),
(592, 48, 'Efésios', 1, 2, 'Graça e paz, de Deus nosso Pai, e do Senhor Jesus Cristo, sejam convosco.'),
(593, 48, 'Efésios', 1, 3, 'Bendito seja o Deus e Pai do nosso Senhor Jesus Cristo, que nos abençoou com todas as bênçãos espirituis nos lugares celestiais em Cristo.'),
(594, 48, 'Efésios', 3, 7, 'Eu fui feito servidor desse evangelho conforme o dom da graça de Deus, que me foi dada segundo a operação do seu poder.'),
(595, 48, 'Efésios', 4, 15, 'Pelo contrário, sigamos a verdade em amor, e cresçamos em tudo naquele que é a cabeça: Cristo.'),
(596, 48, 'Efésios', 4, 29, 'Não saia de vossa boca palavra imoral; mas sim a boa para a edificação conforme a necessidade; para que comunique graça aos que a ouvem.'),
(597, 48, 'Efésios', 6, 23, 'Paz seja com os irmãos, e amor com fé, da parte de Deus Pai, e do Senhor Jesus Cristo.'),
(598, 49, 'Filipenses', 1, 2, 'Haja convosco a graça e paz de Deus nosso Pai, e do Senhor Jesus Cristo.'),
(599, 49, 'Filipenses', 2, 28, 'Por isso eu o enviei mais depressa, a fim de que, vendo-o de novo, alegrei-vos e eu fique menos triste.'),
(600, 49, 'Filipenses', 4, 10, 'Alegrei-me muito no Senhor de que finalmente voltastes a vos lembrardes de mim; aliás, já estáveis lembrando, porém não tínheis oportunidade.'),
(601, 50, 'Colossenses', 3, 12, 'Por isso, como escolhidos de Deus, santos e amados, revesti-vos de sentimentos de misericórdia, bondade, humildade, mansidão, e paciência.'),
(602, 50, 'Colossenses', 3, 21, 'Pais, não provoqueis aos vossos filhos, para que não percam o ânimo.'),
(603, 50, 'Colossenses', 4, 7, 'Tíquico, irmão amado, fiel trabalhador e colaborador no Senhor, vos fará saber tudo o que vem acontecendo comigo.'),
(604, 51, '1 Tessalonicenses', 1, 2, 'Sempre damos graças a Deus por todos vós, fazendo menção de vós em nossas orações.'),
(605, 51, '1 Tessalonicenses', 5, 14, 'Rogamo-vos também, irmãos, que advirtais os desordeiros, consoleis os de pouco ânimo, apoieis aos fracos, e tenhais paciência com todos.'),
(606, 51, '1 Tessalonicenses', 5, 15, 'Tende cuidado para que ninguém retribua o mal com o mal, mas sempre segui o bem, tanto uns com os outros, como com todos.'),
(607, 52, '2 Tessalonicenses', 1, 2, 'Haja entre vós graça e paz de nosso Pai, e do Senhor Jesus Cristo.'),
(608, 52, '2 Tessalonicenses', 3, 8, 'Nem comemos de graça o pão de qualquer um, mas sim com trabalho e cansaço trabalhamos de noite e de dia, para não sermos incômodos a nenhum de vós.'),
(609, 53, '1 Timóteo', 1, 12, 'Agradeço àquele que tem me fortalecido, Cristo Jesus, nosso Senhor, porque me considerou fiel, pondo-me no serviço.'),
(610, 53, '1 Timóteo', 1, 13, 'Antes eu era um blasfemo, perseguidor, e opressor; porém recebi misericórdia, pois foi por ignorância que eu agia com incredulidade.'),
(611, 53, '1 Timóteo', 4, 12, 'Ninguém despreze a tua juventude, mas sê exemplo aos crentes, na palavra, no comportamento, no amor, na fé, e na pureza.'),
(612, 53, '1 Timóteo', 4, 16, 'Tem cuidado de ti mesmo e da doutrina; persevera nessas coisas; porque, se fizeres isso, salvarás tanto a ti mesmo como aos que te ouvem.'),
(613, 54, '2 Timóteo', 1, 13, 'Preserva o exemplo das sãs palavras que tens ouvido de mim, na fé e no amor que há em Cristo Jesus.'),
(614, 54, '2 Timóteo', 1, 14, 'Guarda o bem que te foi confiado por meio do Espírito Santo que habita em nós.'),
(615, 54, '2 Timóteo', 2, 10, 'Por isso tudo suporto por causa dos escolhidos, a fim de que também eles obtenham a salvação que está em Cristo Jesus com glória eterna.'),
(616, 54, '2 Timóteo', 2, 22, 'Foge também dos desejos da juventude; e segue a justiça, a fé, o amor, e a paz, com os que, de coração puro, invocam o Senhor.'),
(617, 54, '2 Timóteo', 4, 15, 'Toma cuidado com ele também, porque ele se opôs muito às nossas palavras.'),
(618, 55, 'Tito', 1, 9, 'Retendo firme a fiel palavra que é conforme o que foi ensinado; para que ele seja capaz, tanto para exortar na sã doutrina, como também para mostrar os erros dos que falam contra ela.'),
(619, 55, 'Tito', 2, 11, 'Porque a graça salvadora de Deus se manifestou a todos os homens.'),
(620, 57, 'Hebreus', 12, 14, 'Buscai a paz com todos, e a santificação, sem a qual ninguém verá o Senhor.'),
(621, 57, 'Hebreus', 13, 6, 'De maneira que devemos ter a confiança de dizer: O Senhor é meu ajudador; não temerei o que o ser humano poderá fazer a mim.'),
(622, 58, 'Tiago', 1, 12, 'Bendito é o homem que suporta a provação; pois, quando for aprovado, receberá a coroa da vida, que o Senhor prometeu aos que o amam.'),
(623, 59, '1 Pedro', 2, 17, 'Honrai a todos: amai aos irmãos, temei a Deus, honrai ao rei.'),
(624, 59, '1 Pedro', 4, 10, 'Cada um sirva aos outros segundo o dom que recebeu, como bons administradores da variada graça de Deus.'),
(625, 59, '1 Pedro', 4, 13, 'Em vez disso, alegrai-vos em serdes participantes das aflições de Cristo; para que, também na revelação de sua glória vos alegreis com júbilo.'),
(626, 60, '2 Pedro', 1, 2, 'Graça e paz vos seja multiplicada pelo conhecimento de Deus, e de Jesus nosso Senhor.'),
(627, 60, '2 Pedro', 1, 11, 'Porque assim vos será abundantemente fornecida a entrada no reino eterno de nosso Senhor e Salvador Jesus Cristo.'),
(628, 60, '2 Pedro', 2, 20, 'Porque se, por causa do conhecimento do Senhor e Salvador Jesus Cristo, tiverem escapado das imundícies do mundo, e novamente se envolverem nelas, e forem vencidos, o fim será pior que o começo.'),
(629, 61, '1 João', 3, 16, 'Nisto conhecemos o amor: ele deu a sua vida por nós. E nós devemos dar as nossas vidas pelos irmãos.'),
(630, 61, '1 João', 4, 1, 'Amados, não creiais em todo espírito, mas provai se os espíritos são da parte de Deus; porque muitos falsos profetas têm vindo ao mundo.'),
(631, 61, '1 João', 4, 7, 'Amados, nos amemos uns aos outros; porque o amor é de Deus, e todo aquele que ama é nascido de Deus e conhece a Deus.'),
(632, 61, '1 João', 4, 9, 'Nisto se manifestou o amor de Deus por nós: que Deus enviou o seu Filho unigênito ao mundo, para que por meio dele vivamos.'),
(633, 61, '1 João', 4, 11, 'Amados, se Deus assim nos amou, também nós devemos amar uns aos outros.'),
(634, 61, '1 João', 4, 12, 'Ninguém jamais viu Deus; se nos amamos uns aos outros, Deus está em nós, e o amor dele em nós é aperfeiçoado.'),
(635, 64, 'Judas', 1, 2, 'Misericórdia a vós, e a paz e o amor vos sejam multiplicados.'),
(636, 64, 'Judas', 1, 3, 'Amados, procurando eu vos escrever com todo empenho sobre a nossa salvação comum, eu tive por necessário vos escrever e exortar a batalhar pela fé que de uma vez foi entregue aos santos.'),
(637, 64, 'Judas', 1, 21, 'Conservai a vós mesmos no amor de Deus, esperando a misericórdia de nosso Senhor Jesus Cristo para a vida eterna.'),
(638, 64, 'Judas', 1, 25, 'Ao único Deus, nosso Salvador, por meio de Jesus Cristo nosso Senhor, seja a glória e majestade, poder e autoridade, agora, e para todo o sempre, Amém!')
ON CONFLICT (id) DO UPDATE SET
  livro_num = EXCLUDED.livro_num, livro_nome = EXCLUDED.livro_nome,
  capitulo = EXCLUDED.capitulo, numero = EXCLUDED.numero, texto = EXCLUDED.texto;

CREATE OR REPLACE FUNCTION public.gerar_agenda_versiculos(p_data_local date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_versos integer;
  v_dia_indice integer;
  v_prev_minuto integer;
  v_min_inicio integer := 0;
  v_min_agora integer;
  v_meta integer;
  v_folga integer;
  v_offsets integer[] := ARRAY[]::integer[];
  v_minutos integer[];
  v_minuto integer;
  v_slot integer;
  v_idx integer;
  v_agendado timestamptz;
  v_i integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('mmibnm_versiculo_agenda'), p_data_local - DATE '2000-01-01');

  IF EXISTS (SELECT 1 FROM public.versiculo_agenda WHERE data_local = p_data_local) THEN
    RETURN 0;
  END IF;

  SELECT count(*) INTO v_total_versos FROM public.versiculo_catalogo;
  IF v_total_versos < 6 THEN
    RAISE EXCEPTION 'Catálogo de versículos vazio/incompleto; não foi criada a agenda.';
  END IF;

  -- Mantém pelo menos uma hora entre o último aviso do dia anterior e o primeiro de hoje.
  SELECT max(
    EXTRACT(HOUR FROM (a.agendado_em AT TIME ZONE 'America/Sao_Paulo'))::integer * 60 +
    EXTRACT(MINUTE FROM (a.agendado_em AT TIME ZONE 'America/Sao_Paulo'))::integer
  )
  INTO v_prev_minuto
  FROM public.versiculo_agenda a
  WHERE a.data_local = p_data_local - 1;

  IF v_prev_minuto IS NOT NULL THEN
    v_min_inicio := greatest(v_min_inicio, v_prev_minuto + 60 - 1440);
  END IF;

  -- Na implantação, não envia notificações atrasadas do começo do dia.
  -- O primeiro horário de hoje fica alguns minutos à frente; amanhã terá os seis.
  IF p_data_local = timezone('America/Sao_Paulo', clock_timestamp())::date THEN
    v_min_agora := EXTRACT(HOUR FROM timezone('America/Sao_Paulo', clock_timestamp()))::integer * 60 +
                   EXTRACT(MINUTE FROM timezone('America/Sao_Paulo', clock_timestamp()))::integer + 2;
    v_min_inicio := greatest(v_min_inicio, v_min_agora);
  END IF;

  IF v_min_inicio > 1439 THEN
    RETURN 0;
  END IF;

  -- Até seis horários aleatórios, com separação mínima de 60 minutos.
  v_meta := least(6, 1 + ((1439 - v_min_inicio) / 60));
  v_folga := 1439 - v_min_inicio - ((v_meta - 1) * 60);

  -- Escolhe deslocamentos aleatórios ordenados. A folga garante a distância mínima.
  FOR v_i IN 1..v_meta LOOP
    v_offsets := array_append(v_offsets, floor(random() * (v_folga + 1))::integer);
  END LOOP;
  SELECT array_agg(x ORDER BY x) INTO v_minutos FROM unnest(v_offsets) AS offsets(x);

  v_dia_indice := p_data_local - DATE '2026-01-01';
  FOR v_slot IN 1..v_meta LOOP
    v_minuto := v_min_inicio + v_minutos[v_slot] + ((v_slot - 1) * 60);
    v_idx := (((v_dia_indice * 6 + v_slot - 1) % v_total_versos) + v_total_versos) % v_total_versos + 1;
    v_agendado := (p_data_local::timestamp + (v_minuto * interval '1 minute')) AT TIME ZONE 'America/Sao_Paulo';

    INSERT INTO public.versiculo_agenda (data_local, slot, agendado_em, versiculo_id)
    VALUES (p_data_local, v_slot, v_agendado, v_idx)
    ON CONFLICT (data_local, slot) DO NOTHING;
  END LOOP;

  RETURN v_meta;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_versiculo_agenda()
RETURNS TABLE (
  event_id uuid,
  claim_token uuid,
  livro_num smallint,
  livro_nome text,
  capitulo smallint,
  numero smallint,
  texto text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT a.event_id
    FROM public.versiculo_agenda a
    WHERE (
      (a.estado = 'pendente' AND a.agendado_em <= now() AND a.tentativas < 3)
      OR
      (a.estado = 'processando' AND a.reservado_em < now() - interval '10 minutes' AND a.tentativas < 3)
    )
    ORDER BY a.agendado_em
    LIMIT 1
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.versiculo_agenda a
    SET estado = 'processando',
        claim_token = gen_random_uuid(),
        reservado_em = now(),
        tentativas = a.tentativas + 1
    FROM due
    WHERE a.event_id = due.event_id
    RETURNING a.event_id, a.claim_token, a.versiculo_id
  )
  SELECT c.event_id, c.claim_token, v.livro_num, v.livro_nome, v.capitulo, v.numero, v.texto
  FROM claimed c
  JOIN public.versiculo_catalogo v ON v.id = c.versiculo_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_versiculo_agenda(
  p_event_id uuid,
  p_claim_token uuid,
  p_success boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.versiculo_agenda a
  SET estado = CASE
        WHEN p_success THEN 'enviado'
        WHEN a.tentativas >= 3 THEN 'falhou'
        ELSE 'pendente'
      END,
      enviado_em = CASE WHEN p_success THEN now() ELSE NULL END,
      reservado_em = NULL,
      claim_token = NULL
  WHERE a.event_id = p_event_id
    AND a.claim_token = p_claim_token
    AND a.estado = 'processando';
END;
$$;

CREATE OR REPLACE FUNCTION public.autorizar_versiculo_cron(p_secret text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(EXISTS (
    SELECT 1
    FROM vault.decrypted_secrets s
    WHERE s.name = 'mmibnm_versiculo_cron_secret'
      AND s.decrypted_secret = p_secret
  ), false);
$$;

CREATE OR REPLACE FUNCTION public.tick_versiculo_agenda()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_hoje date := timezone('America/Sao_Paulo', now())::date;
  v_secret text;
BEGIN
  PERFORM public.gerar_agenda_versiculos(v_hoje);
  PERFORM public.gerar_agenda_versiculos(v_hoje + 1);

  SELECT s.decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets s
  WHERE s.name = 'mmibnm_versiculo_cron_secret'
  ORDER BY s.updated_at DESC
  LIMIT 1;
  IF coalesce(v_secret, '') = '' THEN
    RAISE EXCEPTION 'Configure o secret mmibnm_versiculo_cron_secret no Supabase Vault.';
  END IF;

  PERFORM net.http_post(
    url := 'https://whtbzermbyuxicswyvsy.supabase.co/functions/v1/versiculo-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-ibnm-versiculo-secret', v_secret
    ),
    body := jsonb_build_object('origem', 'pg_cron')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.gerar_agenda_versiculos(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_versiculo_agenda() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_versiculo_agenda(uuid,uuid,boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.autorizar_versiculo_cron(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tick_versiculo_agenda() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.autorizar_versiculo_cron(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_versiculo_agenda() TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_versiculo_agenda(uuid,uuid,boolean) TO service_role;

-- Um único job: gera a agenda de hoje/amanhã e aciona a função push a cada minuto.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT jobid FROM cron.job WHERE jobname = 'mmibnm-versiculo-push' LOOP
    PERFORM cron.unschedule(r.jobid);
  END LOOP;
  PERFORM cron.schedule(
    'mmibnm-versiculo-push',
    '* * * * *',
    'SELECT public.tick_versiculo_agenda();'
  );
END;
$$;
