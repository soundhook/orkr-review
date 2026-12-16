f="flags.mjs"; s=open(f).read()
bad='split("' + chr(10) + '")[0]'
assert s.count(bad)==1, s.count(bad)
s=s.replace(bad,'split(String.fromCharCode(10))[0]')
open(f,"w").write(s); print("fixed")
