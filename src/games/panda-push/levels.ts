/**
 * Panda Push levels (our own wall layouts; baskets and mats placed by a
 * search that kept the hardest solvable arrangement). `par` is the fewest
 * moves, checked by the solver in the tests.
 */
export const LEVELS: { name: string; rows: string[]; par: number }[] = [
  { name: "First Push", par: 4, rows: ["########", "#@ $  .#", "########"] },
  { name: "Garden Path", par: 15, rows: ["#######", "#     #", "# #$# #", "#  @ .#", "#######"] },
  { name: "Side by Side", par: 17, rows: ["########", "#   #. #", "# $ .$ #", "#@ #   #", "########"] },
  { name: "Storehouse", par: 21, rows: ["########", "# .. $ #", "#$  $ @#", "#.     #", "########"] },
  { name: "Corner Mat", par: 24, rows: ["  ####", "###  #", "# $$@#", "# . .#", "##   #", " #####"] },
  { name: "Tea Room", par: 26, rows: [" #####", " # @ ##", "##$   #", "#  .  #", "# $.  #", "#######"] },
  { name: "The Bend", par: 28, rows: ["######", "# $. #", "# ##.#", "#@ $ ###", "###  $ #", "  #   .#", "  ######"] },
  { name: "Two Paths", par: 30, rows: ["#######", "# @.# #", "#  $  #", "# $#  #", "#   . #", "#######"] },
  { name: "Stepping Stones", par: 35, rows: ["######", "#  ..##", "# #$  #", "#  $@ #", "# $.# #", "##    #", " ######"] },
  { name: "Pond Ring", par: 36, rows: ["#########", "#  .#   #", "#       #", "#$ ###  #", "#    $ @#", "#.$.    #", "#########"] },
  { name: "Pillars", par: 42, rows: [" #######", "##   $.#", "#@$#   #", "#    . #", "##$ #  #", " #  .  #", " #######"] },
  { name: "Garden Gate", par: 44, rows: ["  ######", "  #.$  #", "### $ @#", "#.. $# #", "#      #", "###    #", "  ######"] },
  { name: "Four Corners", par: 48, rows: ["#######", "#  .  #", "# .# $#", "# @$$.#", "#  #  #", "#  .$ #", "#######"] },
  { name: "Three Mats", par: 53, rows: ["  #####", "###   #", "#@$ # #", "#..$$ #", "#   . #", "#######"] },
  { name: "Long Hall", par: 55, rows: [" ######", " #.   #", "## ## #", "# $   #", "#  #$@#", "# .  ##", "######"] },
  { name: "Bamboo Yard", par: 60, rows: ["#########", "# . #@  #", "#.    $ #", "## .#$$ #", " # .  $ #", " ## #####", "  #  #", "  ####"] },
  { name: "Winding Path", par: 74, rows: ["  #####", "  #   #", "  #$.@#", "###  ##", "#   $#", "#  # ###", "# .    #", "#  $. ##", "#######"] },
];
