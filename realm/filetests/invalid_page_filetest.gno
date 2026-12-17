// PKGPATH: gno.land/r/suika/fossil/main
package main

import "gno.land/r/suika/fossil/v1"

func main() {
	fossil.List(0, fossil.MaxPageSize+1)
}

// Error:
// page size exceeds maximum
