/** Display a timestamp in UTC without changing its stored value. */
export function formatUtc(value:string):string {
 const date=new Date(value);
 return Number.isNaN(date.getTime())?value:date.toISOString().replace("T"," ").slice(0,16)+" UTC";
}
