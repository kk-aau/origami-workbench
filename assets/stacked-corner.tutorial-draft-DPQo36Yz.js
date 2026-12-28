var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "97c3b4e4-916e-47b7-a2b9-3de2c0fd8a6d",
    "title": "两层一起折，还是只折表层？",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "d0b7771c-fedb-44aa-b120-554f7f19a753",
        "name": "从对折的正方形开始",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "3f8fd88f-e7ea-4995-9d6c-59f29306efd1",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "这张纸已沿对角线对折。右下角的两个纸尖叠在一起。先试试默认画线，再试试只折表层。按空格继续。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "bb9f0cde-584c-4f99-a062-5b783683da27",
        "name": "选择谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "23597c92-8e37-4dca-b58e-db8a9e13d9b0",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7d649b12-304d-4326-9020-abeb34314861",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c02f6a7e-993e-44f1-94e9-19674ae29730",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "title": "",
              "body": "点击「谷线」。还没有单独选纸面时，折线默认作用于经过的所有纸层。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2769b7e6-835e-451a-9fec-18ee099f9958",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击「谷线」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "137259a5-6f7e-4426-9497-e3bdaaf01239",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "2769b7e6-835e-451a-9fec-18ee099f9958"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "5fedb28b-3d2c-485c-aa2d-64d569c01574",
        "name": "让纸角保持折起",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "7531d969-a1a7-4fc5-9fb2-95acd46c1230",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9fe324bf-28b8-4fe1-aded-b954139fc2a4"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "76578e5e-3ad2-4caf-a68b-13f4c55bdb28",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9fe324bf-28b8-4fe1-aded-b954139fc2a4"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b34d1d01-36ce-4e80-ac9c-5a177e3611d0",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "9fe324bf-28b8-4fe1-aded-b954139fc2a4"
            ],
            "config": {
              "title": "",
              "body": "点击「折叠」。这一次我们要把两个重叠的纸尖一起翻过去。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a0b68f0e-c0fa-4730-a2aa-bc9874c1d6c3",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "9fe324bf-28b8-4fe1-aded-b954139fc2a4"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击「折叠」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4c75bfbb-4268-4e88-82a2-7fc58a922860",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "a0b68f0e-c0fa-4730-a2aa-bc9874c1d6c3"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "2a6e3501-0320-4040-b12f-d75ef2f71889",
        "name": "选择线段工具",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "2ffc22c3-38ab-4557-9301-a32174e0e308",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "146de7ee-c40a-4b1a-8c38-cb0f1afd00d5",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8681dace-02e9-4c18-baf3-dc623fb808bb",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "title": "",
              "body": "点「线段」。一条线就能同时折起两层纸角。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a4ca2182-3f23-4adb-a2a3-edda194e828c",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击「线段」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b00e0bbb-3c1a-4905-be51-4643b8fa228d",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "a4ca2182-3f23-4adb-a2a3-edda194e828c"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "444f84d4-8397-4bd1-9c5a-e543ceb33109",
        "name": "画一条穿过两层的谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "68887f1a-0d01-45c9-a33c-bf2337a8476e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "b3009cde-fcba-433f-9a49-031bc3054a4e",
              "4e4c505a-abf5-4592-90bf-4f446212307b"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3f794b0d-6558-4e38-9d81-43f289eb6d63",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "b3009cde-fcba-433f-9a49-031bc3054a4e",
              "4e4c505a-abf5-4592-90bf-4f446212307b"
            ],
            "config": {
              "gesture": "click",
              "duration": 3200,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "39ea9c32-8f86-4f6e-b455-2b0fea3ccf43",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "从底边靠右的四等分点起笔，点右边靠下的四等分点。这里有两层纸，两层都会折。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1c46a32f-a063-4b51-8ee8-df9a5472b75a",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "b3009cde-fcba-433f-9a49-031bc3054a4e",
              "4e4c505a-abf5-4592-90bf-4f446212307b"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请从底边画到右边。画错时可按 Ctrl+Z 撤销。",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d87f616e-f9fb-45a7-be40-4376cc50330f",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "drawn",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请撤销画错的线，确认折叠效果作用于全部两层，再连接两个标记点。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "15315f02-8027-4674-9054-5843352946cc",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "all",
            "children": [
              {
                "op": "leaf",
                "moduleId": "1c46a32f-a063-4b51-8ee8-df9a5472b75a"
              },
              {
                "op": "leaf",
                "moduleId": "d87f616e-f9fb-45a7-be40-4376cc50330f"
              }
            ]
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "b8b0ad4d-21e2-45b9-a74b-9ea916aeb766",
        "name": "看看展开的两层纸",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "e265d299-2b23-4098-8907-8f84273937dc",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "58ca4b3b-7769-4231-a820-f7f37c72c537",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "24f100bf-c67a-4725-a10c-5504e47c443e",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "title": "",
              "body": "看操作后 CP，两个对角都出现了新折痕。因为一层翻过面，展开后正好一山一谷。点「下一步」。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8eb67406-7def-472b-9ade-460bee01d1c3",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "fixed-required",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请撤销画错的线，确认折叠效果作用于全部两层，再连接两个标记点。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c5075309-2aef-4e33-b45e-dea24adb7b58",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "8eb67406-7def-472b-9ade-460bee01d1c3"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "d705f3e2-0163-4356-a27d-d473e5ab35e3",
        "name": "固定大面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "fac6c93c-f0ca-47b2-bb22-3b93b903934b",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9b958b17-4b5c-48ed-8dc2-8bf327075a92"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "40fc6450-3e9b-4bbf-a7b6-05dd69904394",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9b958b17-4b5c-48ed-8dc2-8bf327075a92"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "be2fcd57-609f-4ecc-977f-a3341d0517e0",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点击主图标记处，让大面保持原位，只翻动右下方的纸角。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "716a1e30-09d3-4024-af43-0dd09b232c8d",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "fixed",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": true,
              "x": 70,
              "y": 70,
              "errorText": "请点「重新选面」，固定折线左上方的大面。出现多层选项时选最上层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a13d9d90-dce9-4e4c-8188-2d16bb7c4e77",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "716a1e30-09d3-4024-af43-0dd09b232c8d"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "64a7567d-2d34-4663-b21c-f0f60a31d72b",
        "name": "查看两层一起折的结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "20ded586-11ff-4a2e-8382-851eb3c217a3",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a97541b3-1e7e-40e0-b558-99e9e5fdd37d",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "160188d3-7f77-4efb-be3e-9891f1fc8201",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "title": "",
              "body": "点击「下一步」，观察右下角的外轮廓。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "20e76309-95d3-4b42-8ccb-bf482585d12a",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "solved",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "requireStackTurn": true,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": true,
              "x": 70,
              "y": 70,
              "errorText": "请撤销画错的线，确认折叠效果作用于全部两层，再连接两个标记点。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4ce49bab-2cd0-4d55-9f7b-3507c8f53999",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "20e76309-95d3-4b42-8ccb-bf482585d12a"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "dec6625a-a83c-4a18-9700-47cae4692c66",
        "name": "两只纸尖都翻了过去",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "4400cd9f-6874-4021-aa33-0a015ebe663c",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "右下角变成了斜边，两个纸尖一起折到了大面上。记住这个轮廓。点「确认并继续」回到最初的三角形。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "c3db556d-60e5-4d60-b23d-0aec096e80b5",
        "name": "在操作后 CP 开启选面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "2911d801-b8cc-4089-9ba3-eb4b9663f57f",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "ed623dd3-2e4b-4d12-b5d8-f22e989179a5"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "687b4d97-705d-4db8-857e-ac1b89029d92",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "ed623dd3-2e4b-4d12-b5d8-f22e989179a5"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4bcd5956-f01a-47eb-8c80-1d9847f30555",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "ed623dd3-2e4b-4d12-b5d8-f22e989179a5"
            ],
            "config": {
              "title": "",
              "body": "已回到第 1 步，刚才的角折线已清除。点右侧「操作后 CP1」下方的「选择纸面」。它决定接下来在哪些层上画线。",
              "layout": "anchor",
              "side": "left",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1a493cfb-6a71-4a69-86cd-046d6a6ac21c",
            "label": "表层观察与选面检测",
            "enabled": true,
            "type": "core.paperScope",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "action": "openScope",
              "minLayers": 2,
              "followHover": true,
              "errorText": "请在操作后 CP 中只选中主图对应的表层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "754a3069-143c-4ea9-9a27-943528148971",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "1a493cfb-6a71-4a69-86cd-046d6a6ac21c"
          }
        },
        "resetPractice": true
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "ebf0e08c-5b69-4c16-8260-0558c4199ca5",
        "name": "把鼠标停在主图纸面上",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "b4c0da7e-7b6e-41bc-b44b-bd987e78f4f5",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9b958b17-4b5c-48ed-8dc2-8bf327075a92"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8c05ea52-3fcf-4ab0-a0b4-213bef877936",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9b958b17-4b5c-48ed-8dc2-8bf327075a92"
            ],
            "config": {
              "gesture": "hover",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e33ade9e-a0fd-4ac5-8a31-2c12f8d74a5a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "把鼠标移到主图三角形内，停一停，不用点。留意「此处纸层」和操作后 CP 里的青色区域。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d0b525cd-d3b3-49c9-993f-bdf0367e59fb",
            "label": "表层观察与选面检测",
            "enabled": true,
            "type": "core.paperScope",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "action": "observeTop",
              "minLayers": 2,
              "followHover": true,
              "errorText": "请打开操作后 CP 的选面模式，把鼠标停在主图内两层重叠的地方。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3469f717-ce6d-45ba-bbf7-178e8c822bc5",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "d0b525cd-d3b3-49c9-993f-bdf0367e59fb"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "card-after",
        "id": "b4085839-2cf2-45be-b42a-c025d59281b6",
        "name": "点选展开图中的表层",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "6e747f59-ff2e-483a-894b-3e845077a2bd",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "7eb3453c-7b22-4af7-bbd0-a82d37deca68"
            ],
            "config": {
              "outline": true,
              "color": "#007594",
              "width": 2.5,
              "dash": false,
              "fill": false,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5feff4f9-4aa1-4048-a49c-3016528bee3a",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "7eb3453c-7b22-4af7-bbd0-a82d37deca68"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "56733d6d-0ebd-4b70-9de7-9ca59d918bea",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "最上层是 F1。它是从正方形左上方翻过来的，所以展开后回到左上方。请点「操作后 CP1」里青色的三角形。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "cbe3669a-f31a-41b2-958b-a3c4dc451e92",
            "label": "表层观察与选面检测",
            "enabled": true,
            "type": "core.paperScope",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "action": "selectTop",
              "minLayers": 2,
              "followHover": true,
              "errorText": "请只选操作后 CP 的左上三角形。点错时再点一次取消，然后选高亮面。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c029c1e4-57d0-4daf-86aa-a4084d7cadd3",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "cbe3669a-f31a-41b2-958b-a3c4dc451e92"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "1046eb47-656f-4315-8a8f-e02df75fa548",
        "name": "给选中的表层画谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "97e153de-e0e2-4b1e-837c-ccee8dfaa13d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5022365b-c3b2-4b2a-bb3b-7590ae1fc8cd",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "98f8c80e-d07c-4763-8451-0d97920713a7",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "title": "",
              "body": "现在只有 F1 会参与画线。点击「谷线」，折线效果保持「折叠」。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3db45cb8-adc9-4fae-b9fb-bc9b834d6567",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "74451092-936a-46d2-9420-eafd838a1ca3"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击「谷线」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "546d5b6b-fc97-4e62-b220-28b22cec90ee",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "3db45cb8-adc9-4fae-b9fb-bc9b834d6567"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "4d14cd9f-4409-4baf-beb1-e80410b5b87a",
        "name": "选择线段工具",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "5b592ab9-be2a-409c-a360-e68fd5f5da1d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e675f62f-5bac-469a-96e4-7b99b585acb8",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0946a8fc-7f00-4d00-a235-73db88760d57",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "title": "",
              "body": "点「线段」。我们会在完全相同的位置画线，只改变作用的纸层。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f3b9eb0d-c145-4fe6-98b8-06f0cc33dbbc",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "5f9a9ce1-628a-469b-be64-568ba6c21861"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击「线段」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "edf9301d-89ba-414b-b7f1-088b6a73a1c1",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "f3b9eb0d-c145-4fe6-98b8-06f0cc33dbbc"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "969d19a3-682d-405b-a64a-e19e80bc70ce",
        "name": "沿原位置只折表层",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "22975226-226d-4cac-99d7-26c07a27dc8b",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "b3009cde-fcba-433f-9a49-031bc3054a4e",
              "4e4c505a-abf5-4592-90bf-4f446212307b"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "aa2b3f57-21e7-438f-948f-18caf41a4277",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "b3009cde-fcba-433f-9a49-031bc3054a4e",
              "4e4c505a-abf5-4592-90bf-4f446212307b"
            ],
            "config": {
              "gesture": "click",
              "duration": 3200,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7a06e997-5344-4ba7-8b29-b4cbb0a49e9f",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "再点底边靠右的四等分点和右边靠下的四等分点。这条谷线只会画在选中的表层。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e00c550d-9878-49f2-aa57-cb2defc0095a",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "b3009cde-fcba-433f-9a49-031bc3054a4e",
              "4e4c505a-abf5-4592-90bf-4f446212307b"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请从底边画到右边。画错时可按 Ctrl+Z 撤销。",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3c9a3ab9-ceed-42c9-a0a6-98b1c39b4016",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "drawn",
              "checkLine": true,
              "style": "valley",
              "layerCount": 1,
              "requireStackTurn": false,
              "requireTopLayer": true,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请撤销画错的线，确认操作后 CP 只选中了左上半张纸，再沿两个标记点画谷线。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a4fc4926-edf7-4c6b-b6a1-4743b75b9d22",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "all",
            "children": [
              {
                "op": "leaf",
                "moduleId": "e00c550d-9878-49f2-aa57-cb2defc0095a"
              },
              {
                "op": "leaf",
                "moduleId": "3c9a3ab9-ceed-42c9-a0a6-98b1c39b4016"
              }
            ]
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "2d35f08b-77d9-42d6-9f5b-7e8f49f4e3bf",
        "name": "这次只有一个纸角有折痕",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "91f9b760-d0e5-48f6-b1ac-b9c407f78b21",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "35220a83-e515-4661-991c-d844e3fad518",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e22b3b52-7a17-460e-ab08-4492edcad3d7",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "title": "",
              "body": "看操作后 CP，只有左上角多了一条折痕。点「下一步」，看看另一层会怎样。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "733e5c7b-2916-4e95-9b62-11c864a4e5d4",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "fixed-required",
              "checkLine": true,
              "style": "valley",
              "layerCount": 1,
              "requireStackTurn": false,
              "requireTopLayer": true,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请撤销画错的线，确认操作后 CP 只选中了左上半张纸，再沿两个标记点画谷线。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e7a2815a-b140-4d4f-b86a-bf5b426676fd",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "733e5c7b-2916-4e95-9b62-11c864a4e5d4"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "82494e2d-6a14-4019-89a5-81ce7bf192b0",
        "name": "固定大面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "d0105447-afe8-4f20-bb2f-468d5b35babf",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9b958b17-4b5c-48ed-8dc2-8bf327075a92"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d2b2ae18-12d1-4ed3-b69d-730263ceab85",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9b958b17-4b5c-48ed-8dc2-8bf327075a92"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f1d6d5a0-0fd3-4a60-a130-41f33eccb93f",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点击主图标记处，让大面保持原位，只翻动右下方的纸角。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ef958881-7c49-4178-a91c-fed82edf90dd",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "fixed",
              "checkLine": true,
              "style": "valley",
              "layerCount": 1,
              "requireStackTurn": false,
              "requireTopLayer": true,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": true,
              "x": 70,
              "y": 70,
              "errorText": "请点「重新选面」，固定折线左上方的大面。出现多层选项时选最上层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "6f49ae3e-3424-4b9c-a1f2-cd6d0e6dcb53",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "ef958881-7c49-4178-a91c-fed82edf90dd"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-window",
        "id": "942a707a-7d9d-48e8-b469-c49841c0d620",
        "name": "查看只折表层的结果",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "62c6c83f-938e-4dd3-b035-d8cbf40c8b70",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "outline": true,
              "color": "#007a70",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.33,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f521a2c0-bf4e-4355-be8c-9133f27b09e8",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "gesture": "click",
              "duration": 2100,
              "hold": 490,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8b5a5549-663f-4270-ad60-da4888304337",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "db126e75-64f4-41b4-b3cc-03aed267d871"
            ],
            "config": {
              "title": "",
              "body": "点「下一步」。留意右下角，下面那层的纸尖还在吗？",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 275,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "9e4d5f8d-fafe-4fee-8769-dc3c51d21134",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "solved",
              "checkLine": true,
              "style": "valley",
              "layerCount": 1,
              "requireStackTurn": false,
              "requireTopLayer": true,
              "effect": "fold",
              "x1": 150,
              "y1": 200,
              "x2": 200,
              "y2": 150,
              "tolerance": 1,
              "checkSide": true,
              "x": 70,
              "y": 70,
              "errorText": "请撤销画错的线，确认操作后 CP 只选中了左上半张纸，再沿两个标记点画谷线。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1db789c3-cb2d-4ef8-b83e-0d899cfda54d",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "9e4d5f8d-fafe-4fee-8769-dc3c51d21134"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "viewportId": "diagram-main",
        "id": "b370dd00-c1ad-4029-87c4-6e5312ab13f2",
        "name": "表层折起，底层留在原位",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "a782e92a-9c58-4131-bd17-847ed11cbca2",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "下层的纸尖还在，右下角仍是直角。两次都在同一位置画谷线，这次只选了 F1，所以只有表层折了起来。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 285,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "74451092-936a-46d2-9420-eafd838a1ca3",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.valley",
          "role": "control"
        }
      },
      {
        "id": "5f9a9ce1-628a-469b-be64-568ba6c21861",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.tool.line",
          "role": "control"
        }
      },
      {
        "id": "9fe324bf-28b8-4fe1-aded-b954139fc2a4",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.fold.fold",
          "role": "control"
        }
      },
      {
        "id": "db126e75-64f4-41b4-b3cc-03aed267d871",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.step.next",
          "role": "control"
        }
      },
      {
        "id": "ed623dd3-2e4b-4d12-b5d8-f22e989179a5",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.cp.faces",
          "role": "control",
          "itemKey": "95bcc73b-bf55-4118-805e-a7b4225dce23"
        }
      },
      {
        "id": "b3009cde-fcba-433f-9a49-031bc3054a4e",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "diagramStep": 1,
        "locator": {
          "drawingPoint": "model",
          "x": 150,
          "y": 200
        },
        "geometryHint": {
          "points": [
            [
              150,
              200
            ]
          ]
        }
      },
      {
        "id": "4e4c505a-abf5-4592-90bf-4f446212307b",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "diagramStep": 1,
        "locator": {
          "drawingPoint": "model",
          "x": 200,
          "y": 150
        },
        "geometryHint": {
          "points": [
            [
              200,
              150
            ]
          ]
        }
      },
      {
        "id": "9b958b17-4b5c-48ed-8dc2-8bf327075a92",
        "workspaceId": "diagram",
        "documentRef": "exercise-stacked-corner",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "diagramStep": 1,
        "locator": {
          "shape": "circle",
          "points": [
            [
              130,
              130
            ],
            [
              139,
              130
            ]
          ]
        }
      },
      {
        "id": "7eb3453c-7b22-4af7-bbd0-a82d37deca68",
        "documentRef": "exercise-stacked-corner",
        "workspaceId": "diagram",
        "businessStepId": "8f7e54cd-3f44-4ea5-8678-35beadb1088c",
        "stateId": "95bcc73b-bf55-4118-805e-a7b4225dce23",
        "phase": "after",
        "viewportId": "card-after",
        "kind": "material-face",
        "locator": {
          "materialId": "[\\"[\\\\\\"344eae0c-730d-4ab4-beed-c2814f70b7b7\\\\\\",\\\\\\"65cf51b4-a53d-4ff5-ba67-6dc63119416c\\\\\\",\\\\\\"baf3f408-fb02-4df3-b114-4f532f31016c\\\\\\",\\\\\\"ec44577a-77a6-4ab0-bbbf-b00b70df304a\\\\\\"]\\"]",
          "outerSignature": "0,0;0,100000000;100000000,0",
          "holeSignatures": [],
          "sourceIds": [
            "65cf51b4-a53d-4ff5-ba67-6dc63119416c",
            "baf3f408-fb02-4df3-b114-4f532f31016c",
            "fold-link:new0:0:0"
          ]
        }
      }
    ],
    "names": {
      "74451092-936a-46d2-9420-eafd838a1ca3": "谷线",
      "5f9a9ce1-628a-469b-be64-568ba6c21861": "线段",
      "9fe324bf-28b8-4fe1-aded-b954139fc2a4": "折叠",
      "db126e75-64f4-41b4-b3cc-03aed267d871": "下一步",
      "ed623dd3-2e4b-4d12-b5d8-f22e989179a5": "操作后 CP · 选择纸面",
      "b3009cde-fcba-433f-9a49-031bc3054a4e": "底边右侧的四等分点",
      "4e4c505a-abf5-4592-90bf-4f446212307b": "右边下侧的四等分点",
      "9b958b17-4b5c-48ed-8dc2-8bf327075a92": "主图大面",
      "7eb3453c-7b22-4af7-bbd0-a82d37deca68": "操作后 CP · 左上三角形"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};