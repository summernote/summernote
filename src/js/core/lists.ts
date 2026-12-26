import func from './func';

/** An array with at least one item. */
export type NonEmptyArray<T> = [T, ...T[]];

type Falsy = null | undefined | false | 0 | 0n | '';

/**
 * returns the first item of an array.
 */
function head<T>(array: Readonly<NonEmptyArray<T>>): T;
function head<T>(array: ArrayLike<T>): T | undefined;
function head<T>(array: ArrayLike<T>) {
  return array[0];
}

/**
 * returns the last item of an array.
 */
function last<T>(array: Readonly<NonEmptyArray<T>>): T;
function last<T>(array: ArrayLike<T>): T | undefined;
function last<T>(array: ArrayLike<T>) {
  return array[array.length - 1];
}

/**
 * returns everything but the last entry of the array.
 */
function initial<T>(array: readonly T[]): T[] {
  return array.slice(0, array.length - 1);
}

/**
 * returns the rest of the items in an array.
 */
function tail<T>(array: readonly T[]): T[] {
  return array.slice(1);
}

/**
 * returns item of array
 */
function find<T, S extends T>(array: ArrayLike<T>, pred: (item: T) => item is S): S | undefined;
function find<T>(array: ArrayLike<T>, pred: (item: T) => unknown): T | undefined;
function find<T>(array: ArrayLike<T>, pred: (item: T) => unknown) {
  for (let idx = 0, len = array.length; idx < len; idx++) {
    const item = array[idx];
    if (pred(item)) {
      return item;
    }
  }
}

/**
 * returns true if all of the values in the array pass the predicate truth test.
 */
function all<T>(array: ArrayLike<T>, pred: (item: T) => unknown): boolean {
  for (let idx = 0, len = array.length; idx < len; idx++) {
    if (!pred(array[idx])) {
      return false;
    }
  }
  return true;
}

/**
 * returns true if the value is present in the list.
 */
function contains<T>(array: readonly T[] | DOMTokenList | null | undefined, item: T | null | undefined): boolean {
  if (array && array.length && item) {
    if ((array as readonly T[]).indexOf) {
      return (array as readonly T[]).indexOf(item) !== -1;
    } else if ((array as DOMTokenList).contains) {
      // `DOMTokenList` doesn't implement `.indexOf`, but it implements `.contains`
      return (array as DOMTokenList).contains(item as string);
    }
  }
  return false;
}

/**
 * get sum from a list
 *
 * @param array - array
 * @param [fn] - iterator
 */
function sum(array: readonly number[]): number;
function sum<T>(array: readonly T[], fn: (item: T) => number): number;
function sum<T>(array: readonly T[], fn?: (item: T) => number) {
  fn = fn || (func.self as (item: T) => number);
  return array.reduce(function(memo, v) {
    return memo + fn!(v);
  }, 0);
}

/**
 * returns a copy of the collection with array type.
 * @param collection - collection eg) node.childNodes, ...
 */
function from<T>(collection: ArrayLike<T>): T[] {
  const result: T[] = [];
  const length = collection.length;
  let idx = -1;
  while (++idx < length) {
    result[idx] = collection[idx];
  }
  return result;
}

/**
 * returns whether list is empty or not
 */
function isEmpty(array: ArrayLike<unknown> | null | undefined): boolean {
  return !array || !array.length;
}

/**
 * cluster elements by predicate function.
 *
 * @param array - array
 * @param fn - predicate function for cluster rule
 */
function clusterBy<T>(array: readonly T[], fn: (itemA: T, itemB: T) => unknown): NonEmptyArray<T>[] {
  if (!array.length) { return []; }
  const aTail = tail(array);
  return aTail.reduce(function(memo, v) {
    const aLast = last(memo)!;
    if (fn(last(aLast), v)) {
      aLast[aLast.length] = v;
    } else {
      memo[memo.length] = [v];
    }
    return memo;
  }, [[head(array)!]] as NonEmptyArray<T>[]);
}

/**
 * returns a copy of the array with all false values removed
 *
 * @param array - array
 */
function compact<T>(array: ArrayLike<T>): Exclude<T, Falsy>[] {
  const aResult: Exclude<T, Falsy>[] = [];
  for (let idx = 0, len = array.length; idx < len; idx++) {
    if (array[idx]) { aResult.push(array[idx] as Exclude<T, Falsy>); }
  }
  return aResult;
}

/**
 * produces a duplicate-free version of the array
 */
function unique<T>(array: ArrayLike<T>): T[] {
  const results: T[] = [];

  for (let idx = 0, len = array.length; idx < len; idx++) {
    if (!contains(results, array[idx])) {
      results.push(array[idx]);
    }
  }

  return results;
}

/**
 * returns next item.
 */
function next<T>(array: readonly T[] | null | undefined, item: T | null | undefined): T | null | undefined {
  if (array && array.length && item) {
    const idx = array.indexOf(item);
    return idx === -1 ? null : array[idx + 1];
  }
  return null;
}

/**
 * returns prev item.
 */
function prev<T>(array: readonly T[] | null | undefined, item: T | null | undefined): T | null | undefined {
  if (array && array.length && item) {
    const idx = array.indexOf(item);
    return idx === -1 ? null : array[idx - 1];
  }
  return null;
}

/**
 * @class core.list
 *
 * list utils
 *
 * @singleton
 * @alternateClassName list
 */
export default {
  head,
  last,
  initial,
  tail,
  prev,
  next,
  find,
  contains,
  all,
  sum,
  from,
  isEmpty,
  clusterBy,
  compact,
  unique,
};
