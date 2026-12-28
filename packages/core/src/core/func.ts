/** The box of a rect in the document. */
export interface Bounds {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * @class core.func
 *
 * func utils (for high-order func's arg)
 *
 * @singleton
 * @alternateClassName func
 */
function eq(itemA: unknown) {
  return function(itemB: unknown) {
    return itemA === itemB;
  };
}

function eq2(itemA: unknown, itemB: unknown) {
  return itemA === itemB;
}

function peq2<K extends PropertyKey>(propName: K) {
  return function<T extends Record<K, unknown>>(itemA: T, itemB: T) {
    return itemA[propName] === itemB[propName];
  };
}

function ok() {
  return true;
}

function fail() {
  return false;
}

function not<A extends unknown[]>(f: (...args: A) => unknown): (...args: A) => boolean {
  return function() {
    return !f.apply(f, arguments as unknown as A);
  };
}

function and<T, A, B>(fA: (item: T) => A, fB: (item: T) => B) {
  return function(item: T) {
    return fA(item) && fB(item);
  };
}

function self<T>(a: T): T {
  return a;
}

function invoke<K extends PropertyKey, A extends unknown[], R>(
  obj: Record<K, (...args: A) => R>,
  method: K
): (...args: A) => R {
  return function() {
    return obj[method].apply(obj, arguments as unknown as A);
  };
}

let idCounter = 0;

/**
 * reset globally-unique id
 *
 */
function resetUniqueId() {
  idCounter = 0;
}

/**
 * generate a globally-unique id
 *
 * @param [prefix]
 */
function uniqueId(prefix?: string | number): string {
  const id = ++idCounter + '';
  return prefix ? prefix + id : id;
}

/**
 * returns bnd (bounds) from rect
 *
 * - IE Compatibility Issue: http://goo.gl/sRLOAo
 * - Scroll Issue: http://goo.gl/sNjUc
 *
 * @param rect
 * @return bounds
 */
function rect2bnd(rect?: Pick<DOMRect, 'top' | 'left' | 'right' | 'bottom'> | null): Bounds {
  if (!rect) {
    return {
      top: 0,
      left: 0,
      width: 0,
      height: 0,
    };
  }

  return {
    top: rect.top + window.pageYOffset,
    left: rect.left + window.pageXOffset,
    width: rect.right - rect.left,
    height: rect.bottom - rect.top,
  };
}

/**
 * returns a copy of the object where the keys have become the values and the values the keys.
 * @param obj
 */
function invertObject<K extends string, V extends PropertyKey>(obj: Record<K, V>): Partial<Record<V, K>> {
  const inverted: Partial<Record<V, K>> = {};
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      inverted[obj[key]] = key;
    }
  }
  return inverted;
}

/**
 * @param namespace
 * @param [prefix]
 */
function namespaceToCamel<P extends string = ''>(namespace: string, prefix?: P): `${P}${string}` {
  prefix = prefix || ('' as P);
  return prefix + namespace.split('.').map(function(name) {
    return name.substring(0, 1).toUpperCase() + name.substring(1);
  }).join('') as `${P}${string}`;
}

/**
 * Returns a function, that, as long as it continues to be invoked, will not
 * be triggered. The function will be called after it stops being called for
 * N milliseconds. If `immediate` is passed, trigger the function on the
 * leading edge, instead of the trailing.
 * @param func
 * @param wait
 * @param [immediate]
 */
function debounce<T, A extends unknown[]>(
  func: (this: T, ...args: A) => void,
  wait: number,
  immediate?: boolean
): (this: T, ...args: A) => void {
  let timeout: number | null | undefined;
  return function() {
    const context = this;
    const args = arguments as unknown as A;
    const later = () => {
      timeout = null;
      if (!immediate) {
        func.apply(context, args);
      }
    };
    const callNow = immediate && !timeout;
    clearTimeout(timeout!);
    timeout = setTimeout(later, wait);
    if (callNow) {
      func.apply(context, args);
    }
  };
}

function isValidUrl(url: string): boolean {
  const expression = /[-a-zA-Z0-9@:%._\+~#=]{2,256}\.[a-z]{2,6}\b([-a-zA-Z0-9@:%_\+.~#?&//=]*)/gi;
  return expression.test(url);
}

/**
 * A new object with the values of all, the last one first. `undefined` counts as
 * missing, and does not replace a value.
 */
function merge<T>(...sources: (Record<string, T> | null | undefined)[]): Record<string, T> {
  const merged: Record<string, T> = {};
  sources.forEach((source) => {
    for (const key in source) {
      if (source[key] !== undefined) {
        merged[key] = source[key];
      }
    }
  });
  return merged;
}

export default {
  eq,
  eq2,
  peq2,
  ok,
  fail,
  self,
  not,
  and,
  invoke,
  resetUniqueId,
  uniqueId,
  rect2bnd,
  invertObject,
  namespaceToCamel,
  debounce,
  isValidUrl,
  merge,
};
