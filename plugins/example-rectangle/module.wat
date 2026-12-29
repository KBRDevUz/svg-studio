(module
  (memory (export "memory") 1 4)
  (data (i32.const 0) "{\22operations\22:[{\22type\22:\22create\22,\22kind\22:\22rect\22,\22x\22:80,\22y\22:60,\22w\22:180,\22h\22:120,\22fill\22:\22#8470ef\22,\22name\22:\22Plugin rectangle\22}]}")
  (func (export "alloc") (param i32) (result i32) i32.const 4096)
  (func (export "run") (param i32 i32) (result i32) i32.const 0)
  (func (export "result_len") (result i32) i32.const 121)
)
