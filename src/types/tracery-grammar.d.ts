/** tracery-grammar（ISC）是 CommonJS 模块且不自带类型，这里只声明项目实际用到的成员。 */
declare module 'tracery-grammar' {
  export interface Grammar {
    flatten(input: string): string;
  }
  interface Tracery {
    setRng(fn: () => number): void;
    createGrammar(rules: Record<string, string | string[]>): Grammar;
  }
  const tracery: Tracery;
  export default tracery;
}
