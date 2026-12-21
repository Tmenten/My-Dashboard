// Roept het hoofdproces aan en maakt van een nette fout weer een echte fout.
export async function call(name, input) {
  const result = await window.dashboard[name](input)
  if (!result.ok) throw new Error(result.error)
  return result.data
}
