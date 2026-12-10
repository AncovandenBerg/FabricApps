/**
 * Which figure to draw for a suspect, from the first name on the file.
 *
 * The ledger has no gender field and should not need one: this only decides
 * which silhouette walks into the room. Known first names come first, then the
 * endings that are overwhelmingly one or the other, and anything unrecognised
 * gets the male figure. It is a drawing choice, not a statement about anyone.
 */

const FEMALE = new Set(
  (
    'abigail alice alicia alison amanda amelia amy andrea angela anna anne annie april ashley barbara beatrice becky bella ' +
    'beth bethany betty brenda bridget caitlin carla carmen carol caroline catherine cathy charlotte chloe christina ' +
    'christine claire clara claudia connie courtney daisy dana danielle dawn deborah debra denise diana diane donna doris ' +
    'dorothy edith eileen elaine eleanor elena eliza elizabeth ella ellen emily emma erin esther eva eve evelyn fiona ' +
    'florence frances freya gemma georgia gillian gloria grace hannah harriet hazel heather heidi helen holly ingrid ' +
    'irene isabel isabella ivy jackie jane janet janice jasmine jean jennifer jenny jessica jill joan joanna joanne ' +
    'josephine joyce judith judy julia julie june karen kate katherine kathleen kathryn katie kay kelly kim kimberly ' +
    'laura lauren leah lena lesley lily linda lisa lizzie lois lorraine louise lucy lydia lynn mabel madeleine maggie ' +
    'margaret maria marie marilyn martha mary matilda maureen maya megan melanie melissa mia michelle mildred miranda ' +
    'molly monica nadia nancy naomi natalie natasha nicola nicole nina nora olivia pamela patricia paula pauline pearl ' +
    'penelope phoebe phyllis priscilla rachel rebecca renee rita roberta rosa rose rosie ruby ruth sally samantha sandra ' +
    'sara sarah sharon sheila shirley sian sophia sophie stella stephanie susan susanna suzanne sylvia tamara tanya ' +
    'teresa tessa theresa tina tracy valerie vanessa vera veronica victoria violet virginia vivian wendy whitney ' +
    'yvonne zoe'
  ).split(' ')
);

const MALE = new Set(
  (
    'aaron adam adrian alan albert alex alexander alfred andrew andy anthony arthur barry ben benjamin bernard bill ' +
    'bob brian bruce callum carl charles chris christian christopher colin craig dale damian dan daniel darren dave ' +
    'david dean dennis derek dominic donald douglas duncan dylan edward edwin eric ernest ethan eugene evan frank ' +
    'frederick gareth gary gavin geoffrey george gerald gordon graham grant greg gregory guy harold harry harvey ' +
    'henry howard hugh ian isaac jack jacob jake james jamie jason jeff jeffrey jeremy jerry jim joe joel john jon ' +
    'jonathan joseph josh joshua julian justin keith ken kenneth kevin kyle lawrence lee leo leonard leslie lewis ' +
    'liam louis luke malcolm mark martin matthew max michael mike mitchell nathan neil neville nicholas nick noah ' +
    'norman oliver oscar owen patrick paul peter philip phil ralph ray raymond reece richard rob robert robin roger ' +
    'ronald ross roy russell ryan sam samuel scott sean sebastian simon spencer stanley stephen steve steven stuart ' +
    'terry theo thomas tim timothy toby tom tony trevor tyler victor vincent walter warren wayne william zachary'
  ).split(' ')
);

export type Figure = 'female' | 'male';

export function figureFor(fullName: string): Figure {
  const first = fullName
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z]/g, '') ?? '';

  if (FEMALE.has(first)) return 'female';
  if (MALE.has(first)) return 'male';
  // Endings that are reliably one or the other. "y" and "n" are left out on
  // purpose: Tony and Jeremy, Karen and Jordan, point both ways.
  if (/(a|ie|ette|elle|ine|lyn|ia|ah)$/.test(first) && first.length > 2) {
    return 'female';
  }
  return 'male';
}
