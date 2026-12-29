import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

// In-memory SQLite is used only for local checks. Production uses Sites D1.
export function localEnv() {
  const sql = new DatabaseSync(':memory:');
  const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
  for(const entry of journal.entries)sql.exec(readFileSync(new URL('../drizzle/'+entry.tag+'.sql',import.meta.url),'utf8'));
  function prepare(query, bind=[]) {
    const p=sql.prepare(query);
    return {
      bind(...params) {return prepare(query,params)},
      async first() {return p.get(...bind)??null},
      async all() {return {results:p.all(...bind)}},
      async run() {return {meta:{changes:p.run(...bind).changes}}},
      async inBatch() {return p.columns().length ? this.all() : this.run()}
    };
  }
  async function batch(statements){
    sql.exec('BEGIN');
    try{
      const results=[];
      for(const statement of statements)results.push(await statement.inBatch());
      sql.exec('COMMIT');
      return results;
    }catch(e){sql.exec('ROLLBACK');throw e}
  }
  return {DB:{prepare,batch}, D5_VAULT_KEY:randomBytes(32).toString('base64'),LOCAL_PREVIEW:true};
}
