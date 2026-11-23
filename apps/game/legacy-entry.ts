const game = new URL("../../", location.href);
game.search = location.search;
game.hash = location.hash;
location.replace(game.href);
